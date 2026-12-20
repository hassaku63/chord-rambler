import type { KeyboardEvent } from 'react';
import { describe, expect, it } from 'vitest';
import type { Candidate, ProgressionReading } from '@/shared/api/client';
import { chained } from './Chain';
import { inSight, summaryOf } from './ChordRow';
import { arrange, representativeOf } from './Palette';
import { commandOf, stepped } from './useSketchEditor';

/** A candidate with the fields the sketch screen reads; the rest of the contract is left out. */
function candidate(name: string, numeral: string, kind = 'diatonic', branch = false): Candidate {
  return {
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral },
    members: { basis: 'definition', notes: [] },
    reading: { basis: 'school', kind, function: 'none', modes: [], fromParallelMinor: false },
    explanation: { mechanism: [] },
    ...(branch ? { branch: { basis: 'school', index: 1, seat: kind } } : {}),
  };
}

const KEY = [
  candidate('C', 'I', 'diatonic', true),
  candidate('Dm', 'ii', 'diatonic', true),
  candidate('Em', 'iii'),
  candidate('F', 'IV'),
  candidate('G', 'V', 'diatonic', true),
  candidate('G7', 'V7'),
  candidate('Am', 'vi'),
  candidate('Bdim', 'vii°'),
];
const SECONDARY = [
  candidate('A7', 'V7/ii', 'secondary-dominant'),
  candidate('E', 'V/vi', 'secondary-dominant', true),
];
const BORROWED = [candidate('Fm', 'iv', 'borrowed')];
const GROUPS = [
  { kind: 'diatonic', candidates: KEY },
  { kind: 'secondary-dominant', candidates: SECONDARY },
  { kind: 'borrowed', candidates: BORROWED },
];

describe('arrange', () => {
  it('puts the seven chords of the key in the order of the scale', () => {
    const { inKey } = arrange(GROUPS);
    expect(inKey.map((c) => c?.chord.name)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
  });

  it('shows the branch of each group outside the key, else its first, and the rest below', () => {
    const { outside, more } = arrange(GROUPS);
    expect(outside.map((c) => c.chord.name)).toEqual(['E', 'Fm']);
    expect(more.map((c) => c.chord.name)).toEqual(['G7', 'A7']);
  });
});

describe('representativeOf', () => {
  const seated = (seat: string) => ({
    ...candidate('F', 'IV'),
    branch: { basis: 'school', index: 1, seat },
  });

  it('marks the chord the engine chose for a function', () => {
    expect(representativeOf(seated('tonic'))).toBe('T の代表');
    expect(representativeOf(seated('subdominant'))).toBe('S の代表');
    expect(representativeOf(seated('dominant'))).toBe('D の代表');
  });

  it('marks no chord outside a seat of a function, nor one the engine did not choose', () => {
    expect(representativeOf(seated('secondary-dominant'))).toBeNull();
    expect(representativeOf(seated('borrowed'))).toBeNull();
    expect(representativeOf(candidate('F', 'IV'))).toBeNull();
  });
});

describe('summaryOf', () => {
  const slot = (fn: string, kind: string, cadence: string) => ({
    content: 'chord',
    chord: { basis: 'definition', name: 'X' },
    members: { basis: 'definition', notes: [] },
    reading: { basis: 'school', kind, function: fn, modes: [], fromParallelMinor: false },
    resolution: { basis: 'school', resolution: 'none' },
    cadence: { basis: 'school', cadence },
    tensionCautions: { basis: 'school', cautions: [] },
  });

  it('lines up the functions, the cadences and the chords outside the key', () => {
    const reading = {
      slots: [
        slot('tonic', 'diatonic', 'none'),
        slot('subdominant', 'borrowed', 'none'),
        slot('dominant', 'diatonic', 'none'),
        slot('tonic', 'diatonic', 'authentic'),
      ],
    } as unknown as ProgressionReading;
    expect(summaryOf(reading)).toEqual({
      functions: 'T S D T',
      cadences: ['正格終止'],
      outside: 1,
    });
  });
});

describe('the keys of the editing area', () => {
  const press = (key: string, inField = false) =>
    ({
      key,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      target: { closest: () => (inField ? {} : null) },
    }) as unknown as KeyboardEvent;

  it('reads Cmd+Z as undo', () => {
    expect(commandOf({ ...press('z'), metaKey: true })).toEqual({ kind: 'undo' });
  });

  it.each([
    { key: '1', want: { kind: 'pad', place: 0 } },
    { key: '7', want: { kind: 'pad', place: 6 } },
    { key: '8', want: null },
    { key: 'Escape', want: { kind: 'release' } },
    { key: 'ArrowRight', want: { kind: 'step', step: 1 } },
    { key: 'Backspace', want: { kind: 'remove' } },
  ])('reads $key', ({ key, want }) => {
    expect(commandOf(press(key))).toEqual(want);
  });

  it('leaves the keys typed in a field alone', () => {
    expect(commandOf(press('5', true))).toBeNull();
  });

  it.each([
    // null is the ＋ after the last chord (#341).
    { index: null, count: 4, step: 1 as const, want: null },
    { index: null, count: 4, step: -1 as const, want: 3 },
    { index: 3, count: 4, step: 1 as const, want: null },
    { index: 2, count: 4, step: 1 as const, want: 3 },
    { index: 0, count: 4, step: -1 as const, want: 0 },
    { index: null, count: 0, step: -1 as const, want: null },
  ])('steps from $index of $count by $step', ({ index, count, step, want }) => {
    expect(stepped(index, count, step)).toBe(want);
  });
});

describe('chained', () => {
  const sketch = (id: string, key: string, chords: string[]) => ({
    id,
    name: id,
    progression: { key, slots: chords.map((chord) => ({ chord, beats: 4 })) },
    tempo: 90,
    updatedAt: 0,
  });

  it('puts the sketches one after another in the key of the first', () => {
    const a = sketch('a', 'C', ['C', 'G']);
    const b = sketch('b', 'G', ['Am']);
    expect(chained(['a', 'a', 'b'], [a, b])).toEqual({
      key: 'C',
      slots: ['C', 'G', 'C', 'G', 'Am'].map((chord) => ({ chord, beats: 4 })),
    });
    expect(chained([], [a])).toBeNull();
  });
});

describe('inSight', () => {
  it.each([
    { scroll: 0, left: 40, want: 0 },
    // Past the right edge: scrolls just enough to show the box.
    { scroll: 0, left: 300, want: 64 },
    // Before the left edge: scrolls back to the box.
    { scroll: 120, left: 60, want: 60 },
  ])('scrolls a 280 px line at $scroll to show a 44 px box at $left', ({ scroll, left, want }) => {
    expect(inSight(scroll, 280, left, 44)).toBe(want);
  });
});
