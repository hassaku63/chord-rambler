import { describe, expect, it } from 'vitest';
import type { Candidate, SlotReading, Variation } from '@/shared/api/client';
import {
  briefLine,
  candidateRows,
  edgeWords,
  footprintRows,
  labelRows,
  mechanismLines,
  variationMarks,
} from './labels';

const fm7: Extract<SlotReading, { content: 'chord' }> = {
  content: 'chord',
  chord: { basis: 'definition', name: 'Fm7' },
  members: { basis: 'definition', notes: ['F', 'A♭', 'C', 'E♭'] },
  reading: {
    basis: 'school',
    kind: 'borrowed',
    function: 'none',
    modes: ['dorian', 'phrygian', 'aeolian'],
    fromParallelMinor: true,
  },
  resolution: { basis: 'school', resolution: 'none' },
  cadence: { basis: 'school', cadence: 'none' },
  tensionCautions: { basis: 'school', cautions: [] },
  explanation: { mechanism: [], impression: [] },
};

describe('labelRows', () => {
  it('names the notes outside the key in one row, in the order the server gives them', () => {
    const slot = { ...fm7, outOfKey: { basis: 'computation', notes: ['A♭', 'E♭'] } };

    expect(labelRows(slot).find((row) => row.term === 'ダイアトニックでない音')).toEqual({
      term: 'ダイアトニックでない音',
      word: 'A♭、E♭',
      basis: '計算',
    });
  });

  it('names the resolution of the slot by where it goes, not by the word again', () => {
    const g7 = { ...fm7, resolution: { basis: 'school', resolution: 'expected' } } as const;

    expect(labelRows(g7).find((row) => row.word === '解決')?.term).toBe('次のコードへ');
  });

  it('shows no row for the notes outside the key when the reading has none', () => {
    expect(labelRows(fm7).map((row) => row.term)).not.toContain('ダイアトニックでない音');
  });

  it('names the members first, from the root, in the order the server gives them', () => {
    expect(labelRows(fm7)[0]).toEqual({ term: '構成音', word: 'F A♭ C E♭', basis: '定義' });
  });
});

describe('variationMarks', () => {
  const variation: Variation = {
    chord: { basis: 'definition', name: 'Fm7' },
    isInput: false,
    members: { basis: 'definition', notes: ['F', 'A♭', 'C', 'E♭'] },
    reading: fm7.reading,
    tensionCautions: { basis: 'school', cautions: [] },
    outOfKey: { basis: 'computation', notes: ['A♭', 'E♭'] },
    explanation: { mechanism: [], impression: [] },
  };

  it('names the notes outside the key after the reading, joined as the detail joins them', () => {
    expect(variationMarks(variation)).toEqual(['借用和音', 'ダイアトニックでない音 A♭、E♭']);
  });

  it('shows no mark for the notes outside the key when there are none', () => {
    const inKey = { ...variation, outOfKey: { basis: 'computation', notes: [] } };

    expect(variationMarks(inKey)).toEqual(['借用和音']);
  });
});

describe('edgeWords', () => {
  const g7 = { ...fm7, resolution: { basis: 'school', resolution: 'expected' } } as const;
  const c = { ...fm7, cadence: { basis: 'school', cadence: 'authentic' } } as const;
  const unchosen: SlotReading = { content: 'unchosen' };
  it.each([
    { name: 'nothing to name', before: fm7, after: fm7, want: [] },
    { name: 'the resolution of the chord before', before: g7, after: fm7, want: ['解決'] },
    { name: 'the cadence of the slot after', before: fm7, after: c, want: ['正格終止'] },
    { name: 'both', before: g7, after: c, want: ['解決', '正格終止'] },
    { name: 'not the resolution of the slot after', before: fm7, after: g7, want: [] },
    { name: 'a slot with no chord', before: unchosen, after: unchosen, want: [] },
    { name: 'no reading yet', before: undefined, after: undefined, want: [] },
  ])('names the judgments of the line: $name', ({ before, after, want }) => {
    expect(edgeWords(before, after)).toEqual(want);
  });
});

describe('candidateRows', () => {
  it('names the members of the candidate first', () => {
    const c: Candidate = {
      chord: { basis: 'definition', name: 'C' },
      roman: { basis: 'computation', numeral: 'I' },
      members: { basis: 'definition', notes: ['C', 'E', 'G'] },
      reading: { ...fm7.reading, kind: 'diatonic', function: 'tonic', modes: [] },
      explanation: { mechanism: [], impression: [] },
    };

    expect(candidateRows(c)[0]).toEqual({ term: '構成音', word: 'C E G', basis: '定義' });
    expect(footprintRows(c)[0]).toEqual({ term: '構成音', word: 'C E G', basis: '定義' });
  });
});

describe('footprintRows', () => {
  it('names the resolution as that of the slot before, where the candidate rows name the last', () => {
    const g7: Candidate = {
      chord: { basis: 'definition', name: 'G7' },
      roman: { basis: 'computation', numeral: 'V7' },
      members: { basis: 'definition', notes: ['G', 'B', 'D', 'F'] },
      reading: { ...fm7.reading, kind: 'diatonic', function: 'dominant', modes: [] },
      explanation: { mechanism: [], impression: [] },
      resolution: { basis: 'school', resolution: 'expected' },
    };
    const term = (rows: { term: string }[]) => rows.map((row) => row.term).at(-1);

    // The term says where the resolution goes from, so that it is not the word again (#252, D5).
    expect(term(candidateRows(g7))).toBe('末尾から');
    expect(term(footprintRows(g7))).toBe('前のコードから');
  });
});

describe('briefLine and mechanismLines', () => {
  const g: Candidate = {
    chord: { basis: 'definition', name: 'G' },
    roman: { basis: 'computation', numeral: 'V' },
    members: { basis: 'definition', notes: ['G', 'B', 'D'] },
    reading: { ...fm7.reading, kind: 'diatonic', function: 'dominant', modes: [] },
    explanation: {
      brief: { basis: 'school', text: 'トニックへ向かう緊張を作る' },
      mechanism: [
        {
          basis: 'school',
          text: 'ダイアトニックの和音で、ドミナントとして働き、トニックへ向かう緊張を作る。',
        },
        { basis: 'computation', text: '前の和音から、根音が完全 5 度上へ動く。' },
        { basis: 'convention', text: 'クラシックでは、T から D への動きはより少ない。' },
      ],
      impression: [],
    },
  };

  it('keeps the text the server writes, with the word of its basis', () => {
    expect(briefLine(g)).toEqual({ text: 'トニックへ向かう緊張を作る', basis: '流儀' });
    expect(mechanismLines(g)).toEqual([
      {
        text: 'ダイアトニックの和音で、ドミナントとして働き、トニックへ向かう緊張を作る。',
        basis: '流儀',
      },
      { text: '前の和音から、根音が完全 5 度上へ動く。', basis: '計算' },
      { text: 'クラシックでは、T から D への動きはより少ない。', basis: '慣習' },
    ]);
  });

  it('gives no brief and no sentences when the server gives none', () => {
    const bare = { ...g, explanation: { mechanism: [], impression: [] } };

    expect(briefLine(bare)).toBeUndefined();
    expect(mechanismLines(bare)).toEqual([]);
  });
});
