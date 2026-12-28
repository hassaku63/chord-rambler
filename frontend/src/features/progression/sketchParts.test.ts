import type { KeyboardEvent } from 'react';
import { describe, expect, it } from 'vitest';
import type { Candidate, Progression, ProgressionReading } from '@/shared/api/client';
import { chained } from './Chain';
import { summaryOf } from './ChordRow';
import { arrange, representativeOf } from './Palette';
import type { ReadingState } from './useProgressionReading';
import type { PadChord } from './Palette';
import type { SlotCandidatesState } from './useSlotCandidates';
import {
  commandOf,
  detailOf,
  heldFrom,
  onScreen,
  pitchClassOf,
  soundingAt,
  stepped,
} from './useSketchEditor';

/** A candidate with the fields the sketch screen reads; the rest of the contract is left out. */
function candidate(name: string, numeral: string, kind = 'diatonic', branch = false): Candidate {
  return {
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral },
    members: { basis: 'definition', notes: [] },
    reading: { basis: 'school', kind, function: 'none', modes: [], fromParallelMinor: false },
    explanation: { mechanism: [], impression: [] },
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
    expect(representativeOf(seated('tonic'))).toEqual({
      label: 'T の代表',
      meaning: 'エンジンがトニックの中から選んだ 1 つ',
    });
    expect(representativeOf(seated('subdominant'))).toEqual({
      label: 'S の代表',
      meaning: 'エンジンがサブドミナントの中から選んだ 1 つ',
    });
    expect(representativeOf(seated('dominant'))).toEqual({
      label: 'D の代表',
      meaning: 'エンジンがドミナントの中から選んだ 1 つ',
    });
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

  it('reads Cmd+Z as undo on a layout that types no Latin letter there (#366)', () => {
    expect(commandOf({ ...press('я'), code: 'KeyZ', metaKey: true })).toEqual({
      kind: 'undo',
    });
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

describe('the notes held from the chord before', () => {
  const chord = (notes: string[]) => ({
    content: 'chord',
    chord: { basis: 'definition', name: 'X' },
    members: { basis: 'definition', notes },
    reading: {
      basis: 'school',
      kind: 'diatonic',
      function: 'none',
      modes: [],
      fromParallelMinor: false,
    },
    resolution: { basis: 'school', resolution: 'none' },
    cadence: { basis: 'school', cadence: 'none' },
    tensionCautions: { basis: 'school', cautions: [] },
    explanation: { mechanism: [], impression: [] },
  });
  const progression = {
    key: 'C',
    slots: [
      { beats: 4, content: 'chord', chord: 'Am' },
      { beats: 4, content: 'none' },
      { beats: 4, content: 'chord', chord: 'C/B♭' },
      { beats: 4, content: 'chord', chord: 'F' },
    ],
  } as unknown as Progression;
  const reading = {
    state: 'read',
    reading: {
      slots: [
        chord(['A', 'C', 'E']),
        { content: 'none' },
        chord(['C', 'E', 'G']),
        chord(['F', 'A', 'C']),
      ],
    },
  } as unknown as ReadingState;
  const waiting = { state: 'waiting' } as unknown as ReadingState;

  it('reads the notes a chord sounds, its bass too, and none for a rest, no place or no reading', () => {
    expect(soundingAt(0, progression, reading)).toEqual(['A', 'C', 'E']);
    expect(soundingAt(2, progression, reading)).toEqual(['C', 'E', 'G', 'B♭']);
    expect(soundingAt(1, progression, reading)).toBeNull();
    expect(soundingAt(-1, progression, reading)).toBeNull();
    expect(soundingAt(0, progression, waiting)).toBeNull();
  });

  it.each([
    { members: ['F', 'A', 'C'], before: ['A', 'C', 'E'], want: ['A', 'C'] },
    // Spelled differently, a note of the same pitch class is held, as the engine counts (#348).
    { members: ['F', 'A♭', 'C'], before: ['E', 'G♯', 'B', 'D'], want: ['A♭'] },
    { members: ['C', 'E', 'G'], before: null, want: [] },
  ])('holds $want of $members after $before', ({ members, before, want }) => {
    expect(heldFrom(members, before)).toEqual(want);
  });

  const heard = (name: string, notes: string[]) =>
    ({ ...candidate(name, ''), members: { basis: 'definition', notes } }) as PadChord;
  const none = { state: 'waiting' } as unknown as SlotCandidatesState;

  it.each([
    // A tile chosen: the tile before it; the first has none, nor one after a rest.
    { what: 'F chosen', pad: null, index: 3, read: reading, want: ['C'] },
    { what: 'Am chosen first', pad: null, index: 0, read: reading, want: [] },
    { what: 'C/B♭ chosen after a rest', pad: null, index: 2, read: reading, want: [] },
    // A pad heard to add follows the last chord; to put in place, the tile before the one chosen.
    {
      what: 'Dm to add',
      pad: heard('Dm', ['D', 'F', 'A']),
      index: null,
      read: reading,
      want: ['F', 'A'],
    },
    {
      what: 'Gm in place of F',
      pad: heard('Gm', ['G', 'B♭', 'D']),
      index: 3,
      read: reading,
      want: ['G', 'B♭'],
    },
    {
      what: 'Em in place of Am',
      pad: heard('Em', ['E', 'G', 'B']),
      index: 0,
      read: reading,
      want: [],
    },
    {
      what: 'Dm while not read',
      pad: heard('Dm', ['D', 'F', 'A']),
      index: null,
      read: waiting,
      want: [],
    },
  ])('holds $want for $what', ({ pad, index, read, want }) => {
    expect(detailOf(pad, index, progression, read, none)?.held).toEqual(want);
  });

  it("names a rest N.C. with its plain word, and the rows in the sketch screen's words (#375)", () => {
    expect(detailOf(null, 1, progression, reading, none)?.title).toBe('N.C.（休み）（2 番目）');
    const outside = {
      state: 'read',
      reading: {
        slots: [
          chord(['A', 'C', 'E']),
          { content: 'none' },
          chord(['C', 'E', 'G']),
          {
            ...chord(['F', 'A', 'C']),
            resolution: { basis: 'school', resolution: 'expected' },
            outOfKey: { basis: 'computation', notes: ['A♭'] },
          },
        ],
      },
    } as unknown as ReadingState;
    const terms = detailOf(null, 3, progression, outside, none)?.rows.map((r) => r.term) ?? [];
    expect(terms).toEqual(expect.arrayContaining(['次のコードへ', 'ダイアトニックでない音']));
    expect(terms).not.toEqual(expect.arrayContaining(['次の枠へ']));
    expect(terms).not.toEqual(expect.arrayContaining(['調の外の音']));
  });
});

describe('pitchClassOf', () => {
  it.each([
    { note: 'C', want: 0 },
    { note: 'C♯', want: 1 },
    { note: 'D♭', want: 1 },
    { note: 'B♯', want: 0 },
    { note: 'C♭', want: 11 },
    { note: 'F𝄪', want: 7 },
    { note: 'B𝄫', want: 9 },
    // The members repeat the sign for a double sharp or flat.
    { note: 'F♯♯', want: 7 },
    { note: 'B♭♭', want: 9 },
    { note: 'H', want: null },
    { note: 'C#', want: null },
    { note: '', want: null },
  ])('reads $note as $want', ({ note, want }) => {
    expect(pitchClassOf(note)).toBe(want);
  });
});

describe('onScreen', () => {
  it.each([
    ['次の枠へ', '次のコードへ'],
    ['調の外の音', 'ダイアトニックでない音'],
    ['借り先', '借用元'],
    ['終止', '終止'],
  ])('names the row %s as %s on the sketch screen (#375)', (term, want) => {
    expect(onScreen({ term, word: 'w', basis: 'b' })).toEqual({
      term: want,
      word: 'w',
      basis: 'b',
    });
  });
});
