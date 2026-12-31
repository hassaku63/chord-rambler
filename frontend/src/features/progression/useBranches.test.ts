import { describe, expect, it } from 'vitest';
import type { Candidate } from '@/shared/api/client';
import { branchesOf, seatmatesOf } from './useBranches';

function candidate(
  name: string,
  branch?: { index: number; seat: NonNullable<Candidate['branch']>['seat'] },
  fn: Candidate['reading']['function'] = 'tonic',
): Candidate {
  return {
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral: 'I' },
    members: { basis: 'definition', notes: [] },
    explanation: { mechanism: [], impression: [] },
    reading: {
      basis: 'school',
      kind: 'diatonic',
      function: fn,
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

describe('seatmatesOf', () => {
  const groups = [
    group('diatonic', [
      candidate('Dm', { index: 1, seat: 'subdominant' }, 'subdominant'),
      candidate('Em', { index: 2, seat: 'tonic' }),
      candidate('F', undefined, 'subdominant'),
      candidate('Am'),
      candidate('Dm7', undefined, 'subdominant'),
      candidate('G7', undefined, 'dominant'),
    ]),
    group('secondary-dominant', [
      candidate('A', { index: 4, seat: 'secondary-dominant' }, 'none'),
      candidate('E', undefined, 'none'),
    ]),
    group('borrowed', [candidate('E♭', { index: 5, seat: 'borrowed' }, 'none')]),
  ];
  const branch = (name: string) => {
    const found = groups.flatMap((g) => g.candidates).find((c) => c.chord.name === name);
    if (found === undefined) {
      throw new Error(name);
    }
    return found;
  };

  it('takes the diatonic candidates of the function of a diatonic seat, without the branch', () => {
    expect(names(seatmatesOf(groups, branch('Dm')))).toEqual(['F', 'Dm7']);
    expect(names(seatmatesOf(groups, branch('Em')))).toEqual(['Am']);
  });

  it('takes the group of the kind for the seat of a kind, and nothing for a seat alone', () => {
    expect(names(seatmatesOf(groups, branch('A')))).toEqual(['E']);
    expect(seatmatesOf(groups, branch('E♭'))).toEqual([]);
  });

  it('takes nothing for a candidate that is not a branch', () => {
    expect(seatmatesOf(groups, branch('F'))).toEqual([]);
  });
});
