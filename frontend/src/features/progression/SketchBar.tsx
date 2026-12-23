import { useRef, useState } from 'react';
import { Summary } from './ChordRow';
import type { Sketch } from './sketchbook';
import { MAX_TEMPO, MIN_TEMPO } from './schedule';
import type { LoopPlayback } from './useLoopPlayback';
import { KEYS } from './useProgression';
import { progressionText } from './progressionText';
import { SketchMenu } from './SketchMenu';
import { useSketchCopy } from './useSketchCopy';
import type { ReadingState } from './useProgressionReading';
import type { SketchbookState } from './useSketchbook';

type SketchBarProps = {
  sketch: Sketch;
  book: SketchbookState;
  playback: LoopPlayback;
  reading: ReadingState;
};

/** The tempo as typed: kept as text while it is typed, set when it is left or entered. */
function Tempo({ tempo, onSet }: { tempo: number; onSet: (tempo: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const value = Math.round(Number(draft));
    if (draft !== null && Number.isFinite(value)) {
      onSet(Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, value)));
    }
    setDraft(null);
  };
  return (
    <label className="sk-field">
      テンポ
      <input
        type="number"
        min={MIN_TEMPO}
        max={MAX_TEMPO}
        value={draft ?? tempo}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </label>
  );
}

/**
 * The sketch's name as its heading; pressing it turns it into a field to
 * rename the sketch (#326). Enter or leaving the field keeps the name, Esc
 * drops it; an empty name changes nothing.
 */
function Title({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const title = useRef<HTMLButtonElement>(null);
  const done = (keep: boolean, refocus: boolean) => {
    if (keep && draft !== null) {
      onRename(draft);
    }
    setDraft(null);
    if (refocus) {
      // The field is gone after this render; the focus goes back to the heading.
      requestAnimationFrame(() => title.current?.focus());
    }
  };
  if (draft !== null) {
    return (
      <input
        className="sk-title-field"
        aria-label="スケッチの名前"
        value={draft}
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => done(true, false)}
        onKeyDown={(e) => {
          // Enter and Esc while a Japanese word is being converted belong to the conversion.
          if (e.nativeEvent.isComposing) {
            return;
          }
          if (e.key === 'Enter') {
            done(true, true);
          } else if (e.key === 'Escape') {
            done(false, true);
          }
        }}
      />
    );
  }
  return (
    <h2 className="sk-title">
      <button
        type="button"
        ref={title}
        className="sk-title-edit"
        aria-label={`${name}（名前を変える）`}
        onClick={() => setDraft(name)}
      >
        {name}
      </button>
    </h2>
  );
}

/**
 * What came of copying the progression, on the line under the menu. When it
 * could not copy, it says how to copy by hand, with the platform's copy keys.
 */
function copySentence(state: 'idle' | 'copied' | 'failed', keys: string) {
  if (state === 'copied') {
    return 'コピーしました';
  }
  return state === 'failed'
    ? `自動でコピーできませんでした。選んである文字を ${keys}（タッチの画面では長押し）でコピーしてください`
    : '';
}

/**
 * Above the chords: the sketch's name, key and tempo, with its less frequent
 * actions in a menu; then playing and the reading in a line.
 */
export function SketchBar({ sketch, book, playback, reading }: SketchBarProps) {
  const empty = sketch.progression.slots.length === 0;
  const text = progressionText(sketch);
  const copied = useSketchCopy(text, empty);
  return (
    <>
      <div className="sk-bar">
        <Title name={sketch.name} onRename={book.rename} />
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
        <Tempo tempo={sketch.tempo} onSet={book.setTempo} />
        <button type="button" disabled={!book.canUndo} onClick={book.undo}>
          元に戻す
        </button>
        <span className="sk-spacer" />
        <SketchMenu
          menu={copied.menu}
          items={[
            { label: 'スケッチを複製', onSelect: book.duplicate },
            {
              label: 'コード進行をコピー',
              onSelect: copied.copy,
              disabled: empty,
              shortcut: copied.keys,
            },
            { label: 'スケッチを消す', onSelect: () => book.remove(sketch.id), apart: true },
          ]}
        />
        <p className="sk-copy-note" id="sk-copy-note" role="status">
          {copySentence(copied.note.state, copied.keys.label)}
        </p>
        {copied.note.state === 'failed' && (
          <textarea
            className="sk-copy-text"
            aria-label="コピーするコード進行"
            aria-describedby="sk-copy-note"
            readOnly
            autoFocus
            rows={text.split('\n').length}
            value={copied.note.text}
            onFocus={(e) => e.target.select()}
            onCopy={copied.onFieldCopy}
            onKeyDown={copied.onFieldKey}
          />
        )}
      </div>
      <div className="sk-transport">
        {playback.playing !== null ? (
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
