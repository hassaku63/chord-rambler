import type { LabelRow } from './labels';

/** The mark of the kind of knowledge a label or a sentence rests on (〔流儀〕). */
export function BasisMark({ basis }: { basis: string }) {
  return <span className="basis">〔{basis}〕</span>;
}

/** Labels as terms and words, each word with a mark of the kind of knowledge it rests on. */
export function LabelList({ rows }: { rows: LabelRow[] }) {
  return (
    <dl>
      {rows.map((row) => (
        <div key={row.term} className="label-row">
          <dt>{row.term}</dt>
          <dd>
            {row.word} <BasisMark basis={row.basis} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
