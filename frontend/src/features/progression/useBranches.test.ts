import { describe, expect, it } from 'vitest';
import type { Candidate } from '@/shared/api/client';
import { branchesOf } from './useBranches';

function candidate(
  name: string,
  branch?: { index: number; seat: NonNullable<Candidate['branch']>['seat'] },
): Candidate {
  return {
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral: 'I' },
    members: { basis: 'definition', notes: [] },
    reading: {
      basis: 'school',
      kind: 'diatonic',
      function: 'tonic',
      modes: [],
      fromParallelMinor: false,
    },
    ...(branch && { branch: { basis: 'school' as const, ...branch } }),
  };
}

const group = (kind: string, candidates: Candidate[]) => ({ kind, candidates });
const names = (list: Candidate[]) => list.map((c) => c.chord.name);

describe('branchesOf', () => {
  it('takes the marked candidates in index order (theory-conventions.md, 8)', () => {
    const groups = [
      group('diatonic', [
        candidate('Dm', { index: 1, seat: 'subdominant' }),
        candidate('Dm7'),
        candidate('Em', { index: 2, seat: 'tonic' }),
        candidate('G', { index: 3, seat: 'dominant' }),
      ]),
      group('secondary-dominant', [
        candidate('A', { index: 4, seat: 'secondary-dominant' }),
        candidate('A7'),
      ]),
      group('borrowed', [candidate('E♭', { index: 5, seat: 'borrowed' })]),
    ];
    expect(names(branchesOf(groups))).toEqual(['Dm', 'Em', 'G', 'A', 'E♭']);
  });

  it('sorts by index when marks are out of group order, and skips an unmarked answer', () => {
    const groups = [
      group('diatonic', [candidate('G', { index: 3, seat: 'dominant' })]),
      group('borrowed', [candidate('E♭', { index: 1, seat: 'borrowed' })]),
    ];
    expect(names(branchesOf(groups))).toEqual(['E♭', 'G']);
    expect(branchesOf([group('diatonic', [candidate('C'), candidate('Dm')])])).toEqual([]);
    expect(branchesOf([])).toEqual([]);
  });
});
