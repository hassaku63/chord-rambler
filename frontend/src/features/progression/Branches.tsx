import type { RefObject } from 'react';
import { useId } from 'react';
import { briefLine } from './labels';
import { BasisMark } from './LabelList';
import type { BranchGroup } from './useBranches';

type Props = {
  group: BranchGroup;
  /** The name of the group, which the footprint also shows in words. */
  label: string;
  /**
   * Where the group is: the branches from the last node, the footprint under
   * a node, or the other chords of a seat in the context panel.
   */
  look?: 'tail' | 'footprint' | 'seat';
  /** While the branches of the latest progression are awaited, those shown do nothing. */
  busy?: boolean;
  toolbarRef?: RefObject<HTMLDivElement | null>;
};

/**
 * A group of branches, each a button with its chord and Roman numeral: one
 * Tab stop, the arrows moving between them (the toolbar pattern of WAI-ARIA).
 * The one picked is pressed; the one on trial says so in words and by a
 * dashed line, not by motion or colour alone.
 *
 * A branch from the last node also shows its brief under them, as the server
 * writes it, with the mark of its basis. The brief is part of the button's
 * name, as all its visible text is (WCAG 2.5.3), after the chord and numeral.
 */
export function Branches({ group, label, look = 'tail', busy = false, toolbarRef }: Props) {
  const id = useId();
  const footprint = look === 'footprint';
  const { candidates, picked, auditioning, on } = group;
  // The Tab stop: the branch picked, or the first.
  const stop = candidates.some((c) => c.chord.name === picked) ? picked : candidates[0]?.chord.name;
  return (
    <div className={`branches ${look}`}>
      {footprint && (
        <span id={id} className="footprint-caption">
          {label}
        </span>
      )}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-orientation="vertical"
        {...(footprint ? { 'aria-labelledby': id } : { 'aria-label': label })}
        aria-busy={busy}
        className="branch-list"
      >
        {candidates.map((candidate) => {
          const name = candidate.chord.name;
          const trial = auditioning === name;
          const brief = look === 'tail' ? briefLine(candidate) : undefined;
          return (
            <span key={name} className="branch-item">
              <button
                type="button"
                className="branch"
                aria-pressed={picked === name}
                aria-current={trial || undefined}
                tabIndex={name === stop ? 0 : -1}
                onClick={() => on.click(candidate)}
                onDoubleClick={() => on.confirm(candidate)}
                onKeyDown={(e) => on.keyDown(e, candidate)}
              >
                <span className="branch-head">
                  <span className="branch-name">{name}</span>{' '}
                  <span className="branch-numeral">{candidate.roman.numeral}</span>
                </span>
                {/* A space, so that the name reads "F IV 動き出す…" whatever the layout. */}
                {brief && ' '}
                {brief && (
                  <span className="branch-brief">
                    {brief.text} <BasisMark basis={brief.basis} />
                  </span>
                )}
              </button>
              {trial && <span className="branch-auditioning">聴いている</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
