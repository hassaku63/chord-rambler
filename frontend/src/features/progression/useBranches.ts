import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Candidate, CandidateGroups, Progression } from '@/shared/api/client';
import type { CandidatesState } from './useNextCandidates';
import { useNextCandidates } from './useNextCandidates';
import type { PlaybackState } from './usePlayback';
import { triedAt } from './usePlayback';
import type { ProgressionState } from './useProgression';

/** The branches: candidates that carry a branch mark, in the mark's index order. */
export function branchesOf(groups: CandidateGroups['groups']): Candidate[] {
  return groups
    .flatMap((group) => group.candidates)
    .filter((c): c is Candidate & { branch: NonNullable<Candidate['branch']> } => c.branch != null)
    .sort((a, b) => a.branch.index - b.branch.index);
}

/** The seats of the diatonic functions; the other seats are kinds (theory-conventions.md, 8). */
const FUNCTION_SEATS: readonly string[] = ['tonic', 'subdominant', 'dominant'];

/**
 * The other candidates of a branch's seat, in the order of the answer: for a
 * diatonic seat, the diatonic candidates of its function; for the seat of a
 * kind, the candidates of that kind's group. No branch is among them, so that
 * a branch is not shown twice.
 */
export function seatmatesOf(groups: CandidateGroups['groups'], branch: Candidate): Candidate[] {
  const seat = branch.branch?.seat;
  if (seat === undefined) {
    return [];
  }
  const diatonic = FUNCTION_SEATS.includes(seat);
  return groups
    .filter((group) => group.kind === (diatonic ? 'diatonic' : seat))
    .flatMap((group) => group.candidates)
    .filter((c) => c.branch == null && (!diatonic || c.reading.function === seat));
}

/** Where a branch grows: after the last slot, or beside the slot of the footprint. */
export type BranchPlace = 'tail' | 'footprint';

/** A group of branches: the slot they would go in, the chords picked and on trial, and its events. */
export type BranchGroup = {
  at: number;
  candidates: Candidate[];
  picked: string | null;
  auditioning: string | null;
  on: {
    click: (candidate: Candidate) => void;
    confirm: (candidate: Candidate) => void;
    keyDown: (event: KeyboardEvent<HTMLElement>, candidate: Candidate) => void;
  };
};

/** The branch picked: its candidate, where it grows, and the slot it would go in. */
export type PickedBranch = { candidate: Candidate; place: BranchPlace; at: number };

type Picked = { chord: string; place: BranchPlace; for: Progression };

/** The other chord of the seat on trial, for the branch picked it was tried with. */
type Mate = { chord: string; of: Picked | null };

/**
 * Moves the focus to another branch of the toolbar with the arrows (WAI-ARIA
 * toolbar), and gives its place in the group, or null for another key.
 */
function move(event: KeyboardEvent<HTMLElement>): number | null {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  const toolbar = event.currentTarget.closest('[role="toolbar"]');
  const buttons = Array.from(toolbar?.querySelectorAll('button') ?? []);
  if (step === undefined) {
    return null;
  }
  event.preventDefault();
  const at = buttons.indexOf(event.currentTarget as HTMLButtonElement) + step;
  const to = (at + buttons.length) % buttons.length;
  buttons[to]?.focus();
  return to;
}

/**
 * A key on a candidate of a toolbar: Enter puts it in, with no click after it
 * (it is put in, not picked again); an arrow picks the one it moves to.
 */
function keyOn(
  event: KeyboardEvent<HTMLElement>,
  candidate: Candidate,
  list: Candidate[],
  pick: (candidate: Candidate) => void,
  put: (chord: string) => void,
) {
  if (event.key === 'Enter') {
    event.preventDefault();
    put(candidate.chord.name);
  }
  const to = move(event);
  const moved = to === null ? undefined : list[to];
  if (moved !== undefined) {
    pick(moved);
  }
}

/**
 * The other chords of the seat of a branch picked after the last slot, from
 * the same answer as the branches; none for a branch of the footprint.
 */
function tailMates(picked: PickedBranch | null, candidates: CandidatesState): Candidate[] {
  return picked?.place === 'tail' && candidates.state === 'given'
    ? seatmatesOf(candidates.groups, picked.candidate)
    : [];
}

/** The other chord of the seat on trial, while the branch it was tried with stays picked. */
function triedMate(mate: Mate | null, picked: Picked | null, mates: Candidate[]): string | null {
  return mate !== null && mate.of === picked && mates.some((c) => c.chord.name === mate.chord)
    ? mate.chord
    : null;
}

/**
 * The branches of the explore tab (docs/product/screen-promise.md, 3 and 4):
 * pressing one, or moving to it with the arrows, picks it and plays the slot
 * before with it; focus alone does not, so that Tab passes the branches
 * without letting the chosen slot go. Enter, a double click or the context
 * panel puts it in, and the focus goes to the first of the new branches,
 * silently. The other branches of the step stay as the footprint. A branch
 * picked after the last slot brings the other chords of its seat (#261),
 * tried and put in as the branches are, while the branch stays picked.
 */
export function useBranches(state: ProgressionState, playback: PlaybackState) {
  const { progression, footprint } = state;
  // Asked for even while hidden, so that the last answer is there when the slot is let go.
  const next = useNextCandidates(progression);
  const { beats, candidates, busy } = next;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mate, setMate] = useState<Mate | null>(null);
  const tailRef = useRef<HTMLDivElement>(null);
  // Whether the focus goes to the first new branch when the answer comes.
  const pending = useRef({ focus: false });

  const tail = candidates.state === 'given' ? branchesOf(candidates.groups) : [];
  const placed = footprint && progression.slots[footprint.at]?.chord;
  const unchosen = footprint?.branches.filter((c) => c.chord.name !== placed) ?? [];
  const places = {
    tail: { at: progression.slots.length, candidates: tail },
    footprint: footprint && unchosen.length > 0 ? { at: footprint.at, candidates: unchosen } : null,
  };
  // A pick holds only for the progression it was made in.
  const where = picked?.for === progression ? places[picked.place] : null;
  const found = where?.candidates.find((c) => c.chord.name === picked?.chord);
  const pickedBranch: PickedBranch | null =
    picked && where && found ? { candidate: found, place: picked.place, at: where.at } : null;
  const mates = tailMates(pickedBranch, candidates);

  const touch = (place: BranchPlace, candidate: Candidate) => {
    const group = places[place];
    if (group === null || (place === 'tail' && busy)) {
      return;
    }
    pending.current.focus = false;
    state.select(null);
    const chord = candidate.chord.name;
    setPicked({ chord, place, for: progression });
    setMate(null);
    if (place === 'tail') {
      playback.audition(chord, beats);
    } else {
      playback.auditionIn(group.at, chord);
    }
  };

  const confirm = (place: BranchPlace, chord: string) => {
    if (place === 'tail' && !busy) {
      state.addCandidate(chord, beats);
      state.setFootprint({ at: progression.slots.length, branches: tail });
    } else if (place === 'footprint' && footprint !== null) {
      state.fillSlot(footprint.at, chord);
      state.setFootprint(footprint);
    } else {
      return;
    }
    setPicked(null);
    pending.current.focus = true;
  };

  useEffect(() => {
    if (!pending.current.focus || busy) {
      return;
    }
    pending.current.focus = false;
    const first = tailRef.current?.querySelector('button');
    first?.focus();
  }, [busy, candidates]);

  /** Plays the slot before with another chord of the seat, keeping the branch picked. */
  const tryMate = (candidate: Candidate) => {
    if (busy) {
      return;
    }
    const chord = candidate.chord.name;
    setMate({ chord, of: picked });
    playback.audition(chord, beats);
  };

  const on = (place: BranchPlace, list: Candidate[]): BranchGroup['on'] => ({
    click: (candidate) => touch(place, candidate),
    confirm: (candidate) => confirm(place, candidate.chord.name),
    keyDown: (event, candidate) =>
      keyOn(
        event,
        candidate,
        list,
        (moved) => touch(place, moved),
        (chord) => confirm(place, chord),
      ),
  });

  const group = (place: BranchPlace, at: { at: number; candidates: Candidate[] }): BranchGroup => ({
    ...at,
    picked: pickedBranch?.place === place ? pickedBranch.candidate.chord.name : null,
    auditioning: triedAt(playback.auditioning, at.at),
    on: on(place, at.candidates),
  });

  const seat: BranchGroup = {
    at: places.tail.at,
    candidates: mates,
    picked: triedMate(mate, picked, mates),
    auditioning: triedAt(playback.auditioning, places.tail.at),
    on: {
      click: tryMate,
      confirm: (candidate) => confirm('tail', candidate.chord.name),
      keyDown: (event, candidate) =>
        keyOn(event, candidate, mates, tryMate, (chord) => confirm('tail', chord)),
    },
  };

  return {
    next,
    tail: group('tail', places.tail),
    footprint: places.footprint && group('footprint', places.footprint),
    /** The other chords of the seat of the branch picked after the last slot, if any. */
    seat,
    busy,
    picked: pickedBranch,
    tailRef,
    confirm,
    unpick: () => setPicked(null),
  };
}

export type BranchesState = ReturnType<typeof useBranches>;
