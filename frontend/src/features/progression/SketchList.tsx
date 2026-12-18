import type { Sketch } from './sketchbook';

type SketchListProps = {
  sketches: Sketch[];
  active: string | null;
  onOpen: (id: string) => void;
  /** Shows the start panel for a new sketch. */
  onNew: () => void;
};

/** The sketchbook, newest first: each sketch with its chords in one line. */
export function SketchList({ sketches, active, onOpen, onNew }: SketchListProps) {
  return (
    <nav className="sk-list" aria-label="スケッチ">
      <button type="button" className="sk-new" onClick={onNew} aria-pressed={active === null}>
        ＋ 新しいスケッチ
      </button>
      {sketches.length === 0 ? (
        <p className="sk-note">まだスケッチはありません。</p>
      ) : (
        <ul>
          {sketches.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={s.id === active ? 'true' : undefined}
                onClick={() => onOpen(s.id)}
              >
                <span className="sk-list-name">{s.name}</span>
                <span className="sk-list-chords">
                  {s.progression.slots.length === 0
                    ? '（空）'
                    : s.progression.slots.map((slot) => slot.chord ?? '－').join(' ')}
                </span>
                <span className="sk-list-key">{s.progression.key} major</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <a className="sk-workbench" href="?workbench">
        以前の画面（作業台）を開く
      </a>
    </nav>
  );
}
