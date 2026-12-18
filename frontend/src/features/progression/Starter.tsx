import { useState } from 'react';
import type { Progression } from '@/shared/api/client';
import { PRESETS } from './presets';
import { CHORD_BEATS } from './sketchbook';
import { useKeyChords } from './useKeyChords';
import { KEYS } from './useProgression';

type StarterProps = {
  initialKey: string;
  onStart: (key: string, chords: string[]) => void;
  onPreview: (progression: Progression) => void;
  onRoll: (key: string) => Promise<boolean>;
};

/**
 * How a sketch begins: from a pattern, from chords the engine draws, or from
 * nothing. A pattern shows its chords in the key chosen and no name or mood.
 */
export function Starter({ initialKey, onStart, onPreview, onRoll }: StarterProps) {
  const [key, setKey] = useState(initialKey);
  const [rolling, setRolling] = useState(false);
  const [failed, setFailed] = useState(false);
  const chords = useKeyChords(key);
  const patterns = PRESETS.map((numerals) => ({
    numerals,
    names: numerals.map((n) => chords?.names.get(n) ?? null),
  }));
  return (
    <section className="sk-starter" aria-labelledby="sk-starter-heading">
      <h2 id="sk-starter-heading">新しいスケッチ</h2>
      <label className="sk-field">
        キー
        <select value={key} onChange={(e) => setKey(e.target.value)}>
          {KEYS.map((k) => (
            <option key={k} value={k}>
              {k} major
            </option>
          ))}
        </select>
      </label>

      <h3>型から始める</h3>
      <ul className="sk-patterns">
        {patterns.map(({ numerals, names }) => {
          const ready = names.every((n) => n !== null);
          const list = names.map((n): string => n ?? '…');
          return (
            <li key={numerals.join(' ')} className="sk-pattern">
              <p className="sk-pattern-names">{list.join(' ')}</p>
              <p className="sk-pattern-roman">{numerals.join(' ')}</p>
              <div className="sk-pattern-actions">
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() =>
                    onPreview({ key, slots: list.map((chord) => ({ chord, beats: CHORD_BEATS })) })
                  }
                >
                  聴く<span className="sk-sr">（{list.join(' ')}）</span>
                </button>
                <button
                  type="button"
                  className="sk-primary"
                  disabled={!ready}
                  onClick={() => onStart(key, list)}
                >
                  この型で始める<span className="sk-sr">（{list.join(' ')}）</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sk-starter-other">
        <div>
          <h3>おまかせで作る</h3>
          <p className="sk-note">
            I から始め、エンジンの候補をたどって 4 つ並べます。4
            つ目は、そこで終止になるコードがあれば、その中から選びます。
          </p>
          <button
            type="button"
            disabled={rolling}
            onClick={() => {
              setRolling(true);
              setFailed(false);
              void onRoll(key).then((ok) => {
                setRolling(false);
                setFailed(!ok);
              });
            }}
          >
            {rolling ? '作っています…' : 'おまかせで作る'}
          </button>
          {failed && <p role="status">作れませんでした。サーバーにつながるか確かめてください。</p>}
        </div>
        <div>
          <h3>まっさらから始める</h3>
          <button type="button" onClick={() => onStart(key, [])}>
            まっさらから始める
          </button>
        </div>
      </div>
    </section>
  );
}
