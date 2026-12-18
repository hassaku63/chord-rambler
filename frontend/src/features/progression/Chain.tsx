import { useState } from 'react';
import type { Progression } from '@/shared/api/client';
import type { Sketch } from './sketchbook';

/** The sketches in the order they are to play, one after another, in the key of the first. */
export function chained(ids: string[], sketches: Sketch[]): Progression | null {
  const parts = ids.flatMap((id) => sketches.filter((s) => s.id === id));
  const first = parts[0];
  if (first === undefined) {
    return null;
  }
  return { key: first.progression.key, slots: parts.flatMap((s) => s.progression.slots) };
}

type ChainProps = {
  sketches: Sketch[];
  onPlay: (progression: Progression) => void;
};

/**
 * Sketches put one after another (A A B, say) and played as one: how short
 * sketches become a longer piece. The chain lives until the page closes.
 */
export function Chain({ sketches, onPlay }: ChainProps) {
  const [ids, setIds] = useState<string[]>([]);
  const kept = ids.filter((id) => sketches.some((s) => s.id === id));
  const name = (id: string) => sketches.find((s) => s.id === id)?.name ?? '';
  const progression = chained(kept, sketches);
  if (sketches.length === 0) {
    return null;
  }
  return (
    <section className="sk-chain" aria-labelledby="sk-chain-heading">
      <h2 id="sk-chain-heading">つなげて聴く</h2>
      <ul className="sk-chain-add">
        {sketches.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => setIds([...kept, s.id])}>
              ＋ {s.name}
            </button>
          </li>
        ))}
      </ul>
      {kept.length === 0 ? (
        <p className="sk-note">押した順につながります。</p>
      ) : (
        <>
          <p className="sk-chain-order">{kept.map(name).join(' → ')}</p>
          <div className="sk-chain-actions">
            <button
              type="button"
              className="sk-primary"
              disabled={progression === null || progression.slots.length === 0}
              onClick={() => progression !== null && onPlay(progression)}
            >
              ▶ つなげて再生
            </button>
            <button type="button" onClick={() => setIds([])}>
              空にする
            </button>
          </div>
        </>
      )}
    </section>
  );
}
