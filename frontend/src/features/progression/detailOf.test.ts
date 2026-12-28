import { describe, expect, it } from 'vitest';
import type { Candidate, Progression, Variation } from '@/shared/api/client';
import type { ReadingState } from './useProgressionReading';
import type { SlotCandidatesState } from './useSlotCandidates';
import type { HeardChord } from './useSketchEditor';
import { detailOf } from './useSketchEditor';

type Sentence = Candidate['explanation']['mechanism'][number];

const say = (text: string): Sentence => ({ basis: 'school', text });

/** The reading of a slot with the chord, whose mechanism is the sentences. */
function slotOf(name: string, mechanism: Sentence[]) {
  return {
    content: 'chord',
    chord: { basis: 'definition', name },
    members: { basis: 'definition', notes: [] },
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
    explanation: { mechanism, impression: [] },
  };
}

const progression = {
  key: 'C',
  slots: [
    { beats: 4, content: 'chord', chord: 'C' },
    { beats: 4, content: 'chord', chord: 'C6' },
  ],
} as unknown as Progression;
const reading = {
  state: 'read',
  reading: {
    slots: [slotOf('C', [say('C の読みの文。')]), slotOf('C6', [say('C6 の読みの文。')])],
  },
} as unknown as ReadingState;
const inPlace = {
  state: 'given',
  groups: [
    {
      kind: 'diatonic',
      candidates: [
        {
          chord: { basis: 'definition', name: 'C' },
          explanation: { mechanism: [say('C の候補の文。')], impression: [] },
        } as unknown as Candidate,
      ],
    },
  ],
} as unknown as SlotCandidatesState;

describe('the sentences of the chord chosen (#382)', () => {
  it('are those of the chord as a candidate for its place, when it is one', () => {
    expect(detailOf(null, 0, progression, reading, inPlace)?.sentences).toEqual([
      say('C の候補の文。'),
    ]);
  });

  it('are those of its reading when it is no candidate, so that there are no rows to read', () => {
    expect(detailOf(null, 1, progression, reading, inPlace)?.sentences).toEqual([
      say('C6 の読みの文。'),
    ]);
  });

  it('are those of its reading while the candidates are on their way', () => {
    const waiting = { state: 'waiting' } as unknown as SlotCandidatesState;

    expect(detailOf(null, 0, progression, reading, waiting)?.sentences).toEqual([
      say('C の読みの文。'),
    ]);
  });

  it('are none, for the rows, while the reading is on its way', () => {
    const notRead = { state: 'waiting' } as unknown as ReadingState;

    expect(detailOf(null, 1, progression, notRead, inPlace)?.sentences).toBeNull();
  });
});

describe('a variation heard (#382)', () => {
  const variation = {
    chord: { basis: 'definition', name: 'C6' },
    members: { basis: 'definition', notes: ['C', 'E', 'G', 'A'] },
    explanation: { mechanism: [say('C6 の変形の文。')], impression: [] },
  } as unknown as Variation;

  it('is explained where it would go, in place of the chord chosen', () => {
    const subject = detailOf(variation, 1, progression, reading, inPlace);

    expect(subject?.title).toBe('C6（2 番目に替えるなら）');
    expect(subject?.members).toEqual(['C', 'E', 'G', 'A']);
    expect(subject?.sentences).toEqual([say('C6 の変形の文。')]);
  });

  it('underlines the notes the tile before the chosen one sounds too', () => {
    const before = {
      state: 'read',
      reading: {
        slots: [
          { ...slotOf('C', []), members: { basis: 'definition', notes: ['C', 'E', 'G'] } },
          slotOf('C6', []),
        ],
      },
    } as unknown as ReadingState;

    expect(detailOf(variation, 1, progression, before, inPlace)?.held).toEqual(['C', 'E', 'G']);
  });
});

describe('the impressions of the chord explained (#390)', () => {
  const felt = (text: string) => ({
    basis: 'association',
    text,
    style: 'classical',
    source: { url: 'https://example.org/', title: 'A source' },
  });
  const ending = {
    state: 'read',
    reading: {
      slots: [
        slotOf('C', []),
        {
          ...slotOf('C6', []),
          explanation: { mechanism: [], impression: [felt('C6 の読みの印象。')] },
        },
      ],
    },
  } as unknown as ReadingState;
  const asCandidate = {
    state: 'given',
    groups: [
      {
        kind: 'diatonic',
        candidates: [
          {
            chord: { basis: 'definition', name: 'C6' },
            explanation: { mechanism: [], impression: [felt('C6 の候補の印象。')] },
          },
        ],
      },
    ],
  } as unknown as SlotCandidatesState;

  it('come with the sentences: from the candidate when the chord is one, else from its reading', () => {
    expect(detailOf(null, 1, progression, ending, asCandidate)?.impressions).toEqual([
      felt('C6 の候補の印象。'),
    ]);
    expect(detailOf(null, 1, progression, ending, inPlace)?.impressions).toEqual([
      felt('C6 の読みの印象。'),
    ]);
  });

  it('are those of the pad heard', () => {
    const heard = {
      chord: { basis: 'definition', name: 'G' },
      members: { basis: 'definition', notes: [] },
      explanation: { mechanism: [], impression: [felt('G の印象。')] },
    } as unknown as HeardChord;

    expect(detailOf(heard, null, progression, ending, inPlace)?.impressions).toEqual([
      felt('G の印象。'),
    ]);
  });

  it('are none while the reading is on its way', () => {
    const notRead = { state: 'waiting' } as unknown as ReadingState;

    expect(detailOf(null, 1, progression, notRead, inPlace)?.impressions).toEqual([]);
  });
});
