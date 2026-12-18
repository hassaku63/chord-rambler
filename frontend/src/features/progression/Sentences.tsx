import type { SentenceLine } from './labels';
import { BasisMark } from './LabelList';

/**
 * The sentences of an explanation, as the server writes them, each with the
 * mark of its basis (docs/architecture/explanations.md). The screen does not
 * rewrite them. Nothing when there are none.
 */
export function Sentences({ lines }: { lines: SentenceLine[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <div className="sentences">
      {lines.map((line, i) => (
        <p key={i}>
          {line.text} <BasisMark basis={line.basis} />
        </p>
      ))}
    </div>
  );
}
