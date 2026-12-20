import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Progression } from '@/shared/api/client';
import type { Sketch, SketchAction, Sketchbook } from './sketchbook';
import {
  activeSketch,
  CHORD_BEATS,
  EMPTY_BOOK,
  parseSketchbook,
  SKETCHBOOK_KEY,
  sketchReducer,
} from './sketchbook';
import { KEYS, parseProgression, STORAGE_KEY } from './useProgression';

/**
 * The sketchbook kept in localStorage. On the first visit, a progression the
 * earlier screen saved becomes the first sketch (it is copied, not moved).
 */
export function loadSketchbook(storage: Storage = localStorage): Sketchbook {
  try {
    const stored = storage.getItem(SKETCHBOOK_KEY);
    if (stored !== null) {
      return parseSketchbook(JSON.parse(stored)) ?? EMPTY_BOOK;
    }
    const earlier = storage.getItem(STORAGE_KEY);
    const progression = earlier === null ? null : parseProgression(JSON.parse(earlier));
    if (progression === null || progression.slots.length === 0) {
      return EMPTY_BOOK;
    }
    const at = Date.now();
    const created = sketchReducer(EMPTY_BOOK, {
      type: 'create',
      id: newId(),
      key: progression.key,
      chords: [],
      at,
    });
    return sketchReducer(created, { type: 'edit', progression, at });
  } catch {
    return EMPTY_BOOK;
  }
}

function saveSketchbook(book: Sketchbook) {
  try {
    localStorage.setItem(SKETCHBOOK_KEY, JSON.stringify(book));
  } catch {
    // Storage full or switched off: the sketches live until the page closes.
  }
}

let counter = 0;
/** An id for a new sketch, unique in this browser. */
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}`;
}

/** The last sketch removed, for the notice that offers to bring it back. */
export type Removed = { sketch: Sketch; index: number; active: string | null };

export type SketchbookState = {
  book: Sketchbook;
  sketch: Sketch | null;
  /** Opens a new sketch with the chords, in the key, and answers its id. */
  create: (key: string, chords: string[]) => string;
  duplicate: () => void;
  open: (id: string) => void;
  /** Leaves the sketch open no more: the start panel shows. */
  close: () => void;
  remove: (id: string) => void;
  removed: Removed | null;
  restore: () => void;
  setTempo: (tempo: number) => void;
  /** Names the open sketch; an empty name changes nothing. Not undone, like the tempo. */
  rename: (name: string) => void;
  setKey: (key: string) => void;
  /** Adds a chord of one bar after the last. */
  add: (chord: string) => void;
  /** Puts the chord in place of the one at the index, keeping its length. */
  replace: (index: number, chord: string) => void;
  /** Takes the chord at the index out. */
  removeChord: (index: number) => void;
  canUndo: boolean;
  /** Takes back the last change of the open sketch's chords or key. */
  undo: () => void;
};

/**
 * The sketches, the open one, and the changes to them. Undo holds the
 * progressions of the open sketch before each change, in memory only; opening
 * another sketch starts a new history.
 */
export function useSketchbook(initial: () => Sketchbook = loadSketchbook): SketchbookState {
  const [book, dispatch] = useReducer(sketchReducer, undefined, initial);
  const [past, setPast] = useState<{ id: string | null; progressions: Progression[] }>({
    id: book.active,
    progressions: [],
  });
  const [removed, setRemoved] = useState<Removed | null>(null);
  const sketch = activeSketch(book);

  useEffect(() => saveSketchbook(book), [book]);

  const history = useMemo(
    () => (past.id === book.active ? past.progressions : []),
    [past, book.active],
  );

  const edit = useCallback(
    (change: (progression: Progression) => Progression) => {
      if (sketch === null) {
        return;
      }
      const next = change(sketch.progression);
      if (JSON.stringify(next) === JSON.stringify(sketch.progression)) {
        return;
      }
      setPast({ id: sketch.id, progressions: [...history, sketch.progression] });
      dispatch({ type: 'edit', progression: next, at: Date.now() });
    },
    [sketch, history],
  );

  const act = useCallback((action: SketchAction) => dispatch(action), []);

  return {
    book,
    sketch,
    create: useCallback(
      (key: string, chords: string[]) => {
        setRemoved(null);
        const id = newId();
        act({ type: 'create', id, key, chords, at: Date.now() });
        return id;
      },
      [act],
    ),
    duplicate: useCallback(() => act({ type: 'duplicate', id: newId(), at: Date.now() }), [act]),
    open: useCallback(
      (id: string) => {
        setRemoved(null);
        act({ type: 'open', id });
      },
      [act],
    ),
    close: useCallback(() => act({ type: 'close' }), [act]),
    remove: useCallback(
      (id: string) => {
        const index = book.sketches.findIndex((s) => s.id === id);
        const target = book.sketches[index];
        if (target !== undefined) {
          setRemoved({ sketch: target, index, active: book.active });
          act({ type: 'remove', id });
        }
      },
      [act, book],
    ),
    removed,
    restore: useCallback(() => {
      if (removed !== null) {
        act({ type: 'restore', ...removed });
        setRemoved(null);
      }
    }, [act, removed]),
    setTempo: useCallback((tempo: number) => act({ type: 'tempo', tempo }), [act]),
    rename: useCallback((name: string) => act({ type: 'rename', name }), [act]),
    setKey: useCallback(
      (key: string) => {
        if (KEYS.some((k) => k === key)) {
          edit((p) => ({ ...p, key }));
        }
      },
      [edit],
    ),
    add: useCallback(
      (chord: string) => {
        const name = chord.trim();
        if (name !== '') {
          edit((p) => ({ ...p, slots: [...p.slots, { chord: name, beats: CHORD_BEATS }] }));
        }
      },
      [edit],
    ),
    replace: useCallback(
      (index: number, chord: string) => {
        const name = chord.trim();
        if (name !== '') {
          edit((p) => ({
            ...p,
            slots: p.slots.map((slot, i) =>
              i === index ? { chord: name, beats: slot.beats } : slot,
            ),
          }));
        }
      },
      [edit],
    ),
    removeChord: useCallback(
      (index: number) => edit((p) => ({ ...p, slots: p.slots.filter((_, i) => i !== index) })),
      [edit],
    ),
    canUndo: history.length > 0,
    undo: useCallback(() => {
      const last = history.at(-1);
      if (last !== undefined && sketch !== null) {
        setPast({ id: sketch.id, progressions: history.slice(0, -1) });
        dispatch({ type: 'edit', progression: last, at: Date.now() });
      }
    }, [history, sketch]),
  };
}
