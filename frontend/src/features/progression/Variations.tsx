import type { Variation } from '@/shared/api/client';
import type { VariationsState } from './useVariations';

type VariationsProps = {
  variations: VariationsState;
  /** Plays the variation in the place of the chord chosen, and explains it. */
  onTry: (variation: Variation) => void;
  onTake: (chord: string) => void;
};

/** The chord chosen with another sixth, seventh, sus or tension: to hear and to put in its place. */
export function Variations({ variations, onTry, onTake }: VariationsProps) {
  if (variations.state !== 'given') {
    return null;
  }
  const others = variations.variations.filter((v) => !v.isInput);
  if (others.length === 0) {
    return null;
  }
  return (
    <section className="sk-variations" aria-labelledby="sk-var-heading">
      <h2 id="sk-var-heading">コードタイプを変える</h2>
      <ul>
        {others.map((v) => (
          <li key={v.chord.name}>
            <button type="button" onClick={() => onTry(v)}>
              {v.chord.name}
              <span className="sk-sr"> を聴く</span>
            </button>
            <button type="button" onClick={() => onTake(v.chord.name)}>
              <span className="sk-sr">{v.chord.name} に</span>
              替える
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
