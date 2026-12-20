import type { Progression, Slot } from '@/shared/api/client';
import { DEFAULT_TEMPO, MAX_TEMPO, MIN_TEMPO } from './schedule';
import { KEYS, parseProgression } from './useProgression';

/**
 * The sketchbook: many short progressions, each a sketch the user can open,
 * copy, change and throw away (docs/product/screen-promise.md). Every chord
 * the sketch screen adds is one bar long.
 */
export type Sketch = {
  id: string;
  /** Shown in the list; numbered in the order sketches were made, until the user renames it. */
  name: string;
  progression: Progression;
  tempo: number;
  updatedAt: number;
};

export type Sketchbook = {
  sketches: Sketch[];
  /** The id of the open sketch, or null when none is open (the start panel shows). */
  active: string | null;
  /** The number the next new sketch takes in its name. */
  next: number;
};

/** The length of every chord the sketch screen adds: one bar of 4/4. */
export const CHORD_BEATS = 4;

export const EMPTY_BOOK: Sketchbook = { sketches: [], active: null, next: 1 };

export type SketchAction =
  | { type: 'create'; id: string; key: string; chords: string[]; at: number }
  | { type: 'duplicate'; id: string; at: number }
  | { type: 'open'; id: string }
  | { type: 'close' }
  | { type: 'remove'; id: string }
  | { type: 'restore'; sketch: Sketch; index: number; active: string | null }
  | { type: 'edit'; progression: Progression; at: number }
  | { type: 'tempo'; tempo: number }
  | { type: 'rename'; name: string };

function slotsOf(chords: string[]): Slot[] {
  return chords.map((chord) => ({ chord, beats: CHORD_BEATS }));
}

export function activeSketch(book: Sketchbook): Sketch | null {
  return book.sketches.find((s) => s.id === book.active) ?? null;
}

function changeActive(book: Sketchbook, change: (sketch: Sketch) => Sketch): Sketchbook {
  return {
    ...book,
    sketches: book.sketches.map((s) => (s.id === book.active ? change(s) : s)),
  };
}

function created(book: Sketchbook, action: Extract<SketchAction, { type: 'create' }>): Sketchbook {
  const key = KEYS.some((k) => k === action.key) ? action.key : 'C';
  const sketch: Sketch = {
    id: action.id,
    name: `スケッチ ${book.next}`,
    progression: { key, slots: slotsOf(action.chords) },
    tempo: activeSketch(book)?.tempo ?? DEFAULT_TEMPO,
    updatedAt: action.at,
  };
  return { sketches: [sketch, ...book.sketches], active: sketch.id, next: book.next + 1 };
}

function duplicated(book: Sketchbook, id: string, at: number): Sketchbook {
  const source = activeSketch(book);
  if (source === null) {
    return book;
  }
  const copy: Sketch = {
    ...source,
    id,
    name: `スケッチ ${book.next}`,
    updatedAt: at,
  };
  return { sketches: [copy, ...book.sketches], active: copy.id, next: book.next + 1 };
}

function restored(
  book: Sketchbook,
  action: Extract<SketchAction, { type: 'restore' }>,
): Sketchbook {
  if (book.sketches.some((s) => s.id === action.sketch.id)) {
    return book;
  }
  const sketches = [...book.sketches];
  sketches.splice(Math.min(action.index, sketches.length), 0, action.sketch);
  return { ...book, sketches, active: action.active };
}

/** The open sketch under the name, trimmed; a name that is empty once trimmed changes nothing. */
function renamed(book: Sketchbook, name: string): Sketchbook {
  const trimmed = name.trim();
  return trimmed === '' ? book : changeActive(book, (s) => ({ ...s, name: trimmed }));
}

function isTempo(tempo: number): boolean {
  return Number.isInteger(tempo) && tempo >= MIN_TEMPO && tempo <= MAX_TEMPO;
}

/** The sketchbook after one action. New and copied sketches go to the top of the list. */
export function sketchReducer(book: Sketchbook, action: SketchAction): Sketchbook {
  switch (action.type) {
    case 'create':
      return created(book, action);
    case 'duplicate':
      return duplicated(book, action.id, action.at);
    case 'open':
      return book.sketches.some((s) => s.id === action.id) ? { ...book, active: action.id } : book;
    case 'close':
      return { ...book, active: null };
    case 'remove':
      return {
        ...book,
        sketches: book.sketches.filter((s) => s.id !== action.id),
        active: book.active === action.id ? null : book.active,
      };
    case 'restore':
      return restored(book, action);
    case 'edit':
      return changeActive(book, (s) => ({
        ...s,
        progression: action.progression,
        updatedAt: action.at,
      }));
    case 'tempo':
      return isTempo(action.tempo)
        ? changeActive(book, (s) => ({ ...s, tempo: action.tempo }))
        : book;
    case 'rename':
      return renamed(book, action.name);
  }
}

/** Where the sketchbook is kept in the browser. */
export const SKETCHBOOK_KEY = 'chord-rambler.sketches';

function parseSketch(value: unknown): Sketch | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const { id, name, progression, tempo, updatedAt } = value as Record<string, unknown>;
  const parsed = parseProgression(progression);
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    parsed === null ||
    typeof tempo !== 'number' ||
    !isTempo(tempo) ||
    typeof updatedAt !== 'number'
  ) {
    return null;
  }
  return { id, name, progression: parsed, tempo, updatedAt };
}

/**
 * Turns a stored value into a sketchbook: the one check at the storage
 * boundary. A sketch that cannot be read is left out, not the whole book.
 */
export function parseSketchbook(value: unknown): Sketchbook | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const { sketches, active, next } = value as Record<string, unknown>;
  if (!Array.isArray(sketches)) {
    return null;
  }
  const read = sketches.map(parseSketch).filter((s): s is Sketch => s !== null);
  const open = typeof active === 'string' && read.some((s) => s.id === active) ? active : null;
  const number =
    Number.isInteger(next) && (next as number) > read.length ? (next as number) : read.length + 1;
  return { sketches: read, active: open, next: number };
}
