import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EMPTY_BOOK, SKETCHBOOK_KEY, parseSketchbook, sketchReducer } from './sketchbook';
import { STORAGE_KEY } from './useProgression';
import { loadSketchbook, useSketchbook } from './useSketchbook';

afterEach(() => localStorage.clear());

const chords = (state: ReturnType<typeof useSketchbook>) =>
  state.sketch?.progression.slots.map((s) => s.chord) ?? null;

describe('sketchReducer', () => {
  it('puts a new sketch at the top, opens it and numbers it', () => {
    let book = sketchReducer(EMPTY_BOOK, {
      type: 'create',
      id: 'a',
      key: 'G',
      chords: ['G'],
      at: 1,
    });
    book = sketchReducer(book, { type: 'create', id: 'b', key: 'C', chords: [], at: 2 });
    expect(book.sketches.map((s) => [s.id, s.name])).toEqual([
      ['b', 'スケッチ 2'],
      ['a', 'スケッチ 1'],
    ]);
    expect(book.active).toBe('b');
    expect(book.sketches[1]?.progression).toEqual({ key: 'G', slots: [{ chord: 'G', beats: 4 }] });
  });

  it('copies the open sketch, and a change to the copy leaves the source as it was', () => {
    let book = sketchReducer(EMPTY_BOOK, {
      type: 'create',
      id: 'a',
      key: 'C',
      chords: ['C'],
      at: 1,
    });
    book = sketchReducer(book, { type: 'duplicate', id: 'b', at: 2 });
    book = sketchReducer(book, {
      type: 'edit',
      progression: { key: 'C', slots: [{ chord: 'F', beats: 4 }] },
      at: 3,
    });
    expect(book.sketches.map((s) => s.progression.slots[0]?.chord)).toEqual(['F', 'C']);
    expect(book.sketches[0]?.name).toBe('スケッチ 2');
    // A copy of a copy takes the next number, and its name does not grow (#325).
    book = sketchReducer(book, { type: 'duplicate', id: 'c', at: 4 });
    expect(book.sketches[0]?.name).toBe('スケッチ 3');
  });

  it('renames the open sketch, trimmed, and keeps the name when the new one is empty', () => {
    let book = sketchReducer(EMPTY_BOOK, { type: 'create', id: 'a', key: 'C', chords: [], at: 1 });
    book = sketchReducer(book, { type: 'create', id: 'b', key: 'C', chords: [], at: 2 });
    book = sketchReducer(book, { type: 'rename', name: '  サビの案  ' });
    expect(book.sketches.map((s) => s.name)).toEqual(['サビの案', 'スケッチ 1']);
    expect(sketchReducer(book, { type: 'rename', name: '   ' })).toBe(book);
    expect(
      sketchReducer({ ...book, active: null }, { type: 'rename', name: 'x' }).sketches,
    ).toEqual(book.sketches);
  });

  it('brings a removed sketch back to its place', () => {
    let book = sketchReducer(EMPTY_BOOK, { type: 'create', id: 'a', key: 'C', chords: [], at: 1 });
    book = sketchReducer(book, { type: 'create', id: 'b', key: 'C', chords: [], at: 2 });
    const removed = book.sketches[1];
    if (removed === undefined) throw new Error('no sketch');
    book = sketchReducer(book, { type: 'remove', id: 'a' });
    expect(book.sketches.map((s) => s.id)).toEqual(['b']);
    book = sketchReducer(book, { type: 'restore', sketch: removed, index: 1, active: 'b' });
    expect(book.sketches.map((s) => s.id)).toEqual(['b', 'a']);
  });

  it('keeps the tempo within the range', () => {
    const book = sketchReducer(EMPTY_BOOK, {
      type: 'create',
      id: 'a',
      key: 'C',
      chords: [],
      at: 1,
    });
    expect(sketchReducer(book, { type: 'tempo', tempo: 120 }).sketches[0]?.tempo).toBe(120);
    expect(sketchReducer(book, { type: 'tempo', tempo: 1000 })).toBe(book);
  });
});

describe('parseSketchbook', () => {
  it('leaves out a sketch it cannot read, not the whole book', () => {
    const good = {
      id: 'a',
      name: 'x',
      progression: { key: 'C', slots: [] },
      tempo: 90,
      updatedAt: 1,
    };
    const bad = { ...good, id: 'b', progression: { key: 'H', slots: [] } };
    expect(parseSketchbook({ sketches: [good, bad], active: 'b', next: 3 })).toEqual({
      sketches: [good],
      active: null,
      next: 3,
    });
  });

  it('refuses what is not a sketchbook', () => {
    expect(parseSketchbook({ sketches: 'no' })).toBeNull();
    expect(parseSketchbook(null)).toBeNull();
  });
});

describe('loadSketchbook', () => {
  it('copies the progression the earlier screen saved into the first sketch', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ key: 'F', slots: [{ chord: 'F', beats: 4 }] }),
    );
    const book = loadSketchbook();
    expect(book.sketches).toHaveLength(1);
    expect(book.sketches[0]?.progression).toEqual({ key: 'F', slots: [{ chord: 'F', beats: 4 }] });
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it('starts empty when nothing was saved', () => {
    expect(loadSketchbook()).toEqual(EMPTY_BOOK);
  });
});

describe('useSketchbook', () => {
  it('adds, replaces and removes chords, and undoes each change', () => {
    const { result } = renderHook(() => useSketchbook());
    act(() => {
      result.current.create('C', ['C']);
    });
    act(() => result.current.add('G'));
    act(() => result.current.add('Am'));
    act(() => result.current.replace(1, 'F'));
    expect(chords(result.current)).toEqual(['C', 'F', 'Am']);
    act(() => result.current.removeChord(0));
    expect(chords(result.current)).toEqual(['F', 'Am']);
    act(() => result.current.undo());
    act(() => result.current.undo());
    expect(chords(result.current)).toEqual(['C', 'G', 'Am']);
  });

  it('answers the id of the sketch it starts and opens', () => {
    const { result } = renderHook(() => useSketchbook());
    let id = '';
    act(() => {
      id = result.current.create('C', ['C']);
    });
    expect(result.current.sketch?.id).toBe(id);
  });

  it('starts a new history when another sketch opens', () => {
    const { result } = renderHook(() => useSketchbook());
    act(() => {
      result.current.create('C', []);
    });
    act(() => result.current.add('C'));
    expect(result.current.canUndo).toBe(true);
    act(() => {
      result.current.create('C', []);
    });
    expect(result.current.canUndo).toBe(false);
  });

  it('keeps the sketches over a reload', () => {
    const view = renderHook(() => useSketchbook());
    act(() => {
      view.result.current.create('D', ['D', 'A']);
    });
    view.unmount();
    expect(JSON.parse(localStorage.getItem(SKETCHBOOK_KEY) ?? 'null')).not.toBeNull();
    const { result: reloaded } = renderHook(() => useSketchbook());
    expect(chords(reloaded.current)).toEqual(['D', 'A']);
  });

  it('brings back the sketch it removed', () => {
    const { result } = renderHook(() => useSketchbook());
    act(() => {
      result.current.create('C', ['C']);
    });
    const id = result.current.sketch?.id ?? '';
    act(() => result.current.remove(id));
    expect(result.current.book.sketches).toHaveLength(0);
    act(() => result.current.restore());
    expect(result.current.book.sketches.map((s) => s.id)).toEqual([id]);
    expect(result.current.sketch?.id).toBe(id);
  });
});
