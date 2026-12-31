import { describe, expect, it } from 'vitest';
import type { Candidate, CandidatesAnswer, Progression, ReadingAnswer } from '@/shared/api/client';
import type { DiceApi } from './dice';
import { roll } from './dice';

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

describe('roll', () => {
  /** The engine as the dice see it: the same candidates after any chord, and a cadence after G. */
  function fakeApi(random: () => number): DiceApi {
    return {
      next: (): Promise<CandidatesAnswer> =>
        Promise.resolve({ ok: true, groups: GROUPS } as unknown as CandidatesAnswer),
      read: (progression: Progression): Promise<ReadingAnswer> => {
        const last = progression.slots.at(-1)?.chord;
        const cadence = last === 'C' || last === 'Am' ? 'authentic' : 'none';
        return Promise.resolve({
          ok: true,
          reading: { slots: [{ content: 'chord', cadence: { basis: 'school', cadence } }] },
        } as unknown as ReadingAnswer);
      },
      random,
    };
  }

  it('starts on I, draws two branches in the key, and ends on a chord the engine reads as a cadence', async () => {
    const chords = await roll(
      'C',
      fakeApi(() => 0.99),
    );
    expect(chords).toHaveLength(4);
    expect(chords?.[0]).toBe('C');
    // The branches in the key are C, Dm and G; 0.99 draws the last of each list.
    expect(chords?.slice(1, 3)).toEqual(['G', 'G']);
    expect(['C', 'Am']).toContain(chords?.[3]);
  });

  it('gives null when the server answers nothing', async () => {
    const api: DiceApi = {
      ...fakeApi(() => 0),
      next: () => Promise.resolve({ ok: false, problem: { title: 'x', status: 500 } }),
    };
    expect(await roll('C', api)).toBeNull();
  });
});
