import { useId } from 'react';
import { Branches } from './Branches';
import { candidateMarks, candidateRows, footprintRows, mechanismLines } from './labels';
import { LabelList } from './LabelList';
import { Marks } from './Marks';
import { Sentences } from './Sentences';
import { seatmatesWord } from './terms';
import type { BranchGroup, PickedBranch } from './useBranches';

type Props = {
  picked: PickedBranch;
  /** The other chords of the branch's seat; none for a branch of the footprint. */
  seat: BranchGroup;
  /** While the candidates of the latest progression are awaited, the chords of the seat do nothing. */
  busy: boolean;
  onConfirm: () => void;
};

/**
 * The branch picked, in the context panel: its short marks, the sentences of
 * its mechanism as the server writes them, its labels, and putting it in.
 * Under them, the other chords of its seat (#261), which play and go in as
 * the branches do.
 */
export function BranchDetail({ picked, seat, busy, onConfirm }: Props) {
  const { candidate, place } = picked;
  const name = candidate.chord.name;
  const seatName = candidate.branch?.seat;
  const id = useId();
  const tried = seat.candidates.find((c) => c.chord.name === seat.picked);
  return (
    <section className="branch-detail" aria-labelledby="branch-detail-heading">
      <h3 id="branch-detail-heading">
        {name}（{candidate.roman.numeral}） の札
      </h3>
      <Marks as="p" marks={candidateMarks(candidate)} />
      <Sentences lines={mechanismLines(candidate)} />
      <LabelList rows={place === 'tail' ? candidateRows(candidate) : footprintRows(candidate)} />
      <button
        type="button"
        className="primary-action"
        aria-label={`${name} を確定する`}
        onClick={onConfirm}
      >
        確定する
      </button>
      {seat.candidates.length > 0 && seatName !== undefined && (
        <section className="seatmates" aria-labelledby={id}>
          <h4 id={id}>{seatmatesWord(seatName)}</h4>
          <Branches group={seat} label={seatmatesWord(seatName)} look="seat" busy={busy} />
          {tried !== undefined && (
            <button type="button" onClick={() => seat.on.confirm(tried)}>
              {tried.chord.name} を確定する
            </button>
          )}
        </section>
      )}
    </section>
  );
}
