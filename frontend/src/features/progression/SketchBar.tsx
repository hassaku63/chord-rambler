import { Summary } from './ChordRow';
import type { Sketch } from './sketchbook';
import { MAX_TEMPO, MIN_TEMPO } from './schedule';
import type { LoopPlayback } from './useLoopPlayback';
import { KEYS } from './useProgression';
import type { ReadingState } from './useProgressionReading';
import type { SketchbookState } from './useSketchbook';

type SketchBarProps = {
  sketch: Sketch;
  book: SketchbookState;
  playback: LoopPlayback;
  reading: ReadingState;
};

/** Above the chords: the sketch's key, tempo and copies, then playing and the reading in a line. */
export function SketchBar({ sketch, book, playback, reading }: SketchBarProps) {
  const empty = sketch.progression.slots.length === 0;
  return (
    <>
      <div className="sk-bar">
        <h2 className="sk-title">{sketch.name}</h2>
        <label className="sk-field">
          キー
          <select value={sketch.progression.key} onChange={(e) => book.setKey(e.target.value)}>
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k} major
              </option>
            ))}
          </select>
        </label>
        <label className="sk-field">
          テンポ
          <input
            type="number"
            min={MIN_TEMPO}
            max={MAX_TEMPO}
            value={sketch.tempo}
            onChange={(e) => book.setTempo(Number(e.target.value))}
          />
        </label>
        <button type="button" disabled={!book.canUndo} onClick={book.undo}>
          元に戻す
        </button>
        <span className="sk-spacer" />
        <button type="button" onClick={book.duplicate}>
          複製する
        </button>
        <button type="button" onClick={() => book.remove(sketch.id)}>
          消す
        </button>
      </div>
      <div className="sk-transport">
        {playback.playing === 'sketch' ? (
          <button type="button" className="sk-primary" onClick={playback.stop}>
            ■ 止める
          </button>
        ) : (
          <button type="button" className="sk-primary" disabled={empty} onClick={playback.play}>
            ▶ 再生
          </button>
        )}
        <label className="sk-check">
          <input
            type="checkbox"
            checked={playback.loop}
            onChange={(e) => playback.setLoop(e.target.checked)}
          />
          くり返す
        </label>
        <Summary reading={reading} />
      </div>
      <p className="sk-hint">キーを変えると、コードはそのままで、新しいキーで読み直します。</p>
    </>
  );
}
