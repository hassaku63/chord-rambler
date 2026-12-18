import { useEffect, useRef } from 'react';
import type { Progression } from '@/shared/api/client';
import { Chain } from './Chain';
import { ChordDetail } from './ChordDetail';
import { ChordRow } from './ChordRow';
import { roll } from './dice';
import { Palette } from './Palette';
import type { Sketch } from './sketchbook';
import { SketchBar } from './SketchBar';
import { SketchList } from './SketchList';
import { Starter } from './Starter';
import type { LoopPlayback } from './useLoopPlayback';
import { useLoopPlayback } from './useLoopPlayback';
import type { ReadingState } from './useProgressionReading';
import { useProgressionReading } from './useProgressionReading';
import type { SketchbookState } from './useSketchbook';
import { useSketchbook } from './useSketchbook';
import { useSketchEditor } from './useSketchEditor';
import { useVariations } from './useVariations';
import { Variations } from './Variations';
import './sketch.css';

const NOTHING: Progression = { key: 'C', slots: [] };

type EditorProps = {
  sketch: Sketch;
  book: SketchbookState;
  playback: LoopPlayback;
  reading: ReadingState;
};

/** The open sketch: its chords, the palette to try and take chords, and how the chord works. */
function SketchEditor({ sketch, book, playback, reading }: EditorProps) {
  const { progression } = sketch;
  const editor = useSketchEditor(book, progression, reading, playback);
  const area = useRef<HTMLDivElement>(null);
  // A sketch just opened takes the focus, so that the keys of the editing area work at once.
  useEffect(() => area.current?.focus(), []);
  const variations = useVariations(progression.key, editor.chosen);
  const { index } = editor;
  return (
    // The editing area: the digits 1 to 7 and the arrows work while the focus is in it.
    <div className="sk-edit" ref={area} tabIndex={-1} onKeyDown={editor.onKeyDown}>
      {reading.state === 'refused' && (
        <p className="sk-notice" role="alert">
          読めないコードがあります: {reading.detail}
        </p>
      )}
      {reading.state === 'unreachable' && (
        <p className="sk-notice" role="alert">
          サーバーにつながりません。
        </p>
      )}
      {progression.slots.length === 0 ? (
        <p className="sk-empty">
          下のパレットでコードを押すと聴けます。「足す」か数字キー 1〜7 で並べます。
        </p>
      ) : (
        <ChordRow
          slots={progression.slots}
          reading={reading}
          selected={index}
          sounding={playback.sounding}
          onSelect={(i) => editor.select(i === index ? null : i)}
        />
      )}
      <div className="sk-lower">
        <Palette
          mode={editor.mode}
          groups={editor.groups}
          busy={editor.busy}
          trying={playback.trying}
          onTry={editor.hear}
          onTake={(chord) => editor.take(chord.chord.name)}
          onTyped={editor.take}
        />
        <div className="sk-side">
          <ChordDetail subject={editor.subject} />
          {index !== null && (
            <>
              <Variations
                variations={variations}
                onTry={(chord) => playback.tryIn(index, chord)}
                onTake={editor.take}
              />
              <p className="sk-hint">
                Esc で選択を外すと、末尾に足すパレットに戻ります。Delete で消します。
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The sketch screen (docs/product/screen-promise.md): many short
 * progressions, made by trying chords and taking them, played over and over,
 * with the engine's reading of what each chord does.
 */
export function SketchScreen() {
  const book = useSketchbook();
  const { sketch } = book;
  const playback = useLoopPlayback(sketch?.progression ?? null, sketch?.tempo ?? 90);
  const reading = useProgressionReading(sketch?.progression ?? NOTHING);
  const { halt } = playback;
  const id = sketch?.id ?? null;
  // Another sketch: what sounded for the one before stops.
  useEffect(() => halt(), [id, halt]);
  return (
    <div className="sk-screen">
      <div className="sk-aside">
        <SketchList
          sketches={book.book.sketches}
          active={sketch?.id ?? null}
          onOpen={book.open}
          onNew={book.close}
        />
        <Chain sketches={book.book.sketches} onPlay={playback.preview} />
      </div>
      <div className="sk-main">
        {book.removed !== null && (
          <p className="sk-notice" role="status">
            {book.removed.sketch.name} を消しました。
            <button type="button" onClick={book.restore}>
              取り消す
            </button>
          </p>
        )}
        {sketch === null ? (
          <Starter
            initialKey={book.book.sketches[0]?.progression.key ?? 'C'}
            onPreview={playback.preview}
            playing={playback.playing !== null}
            onStop={playback.stop}
            onStart={(key, chords) => {
              book.create(key, chords);
              if (chords.length > 0) {
                playback.playSoon();
              }
            }}
            onRoll={(key) => {
              playback.unlock();
              return roll(key);
            }}
          />
        ) : (
          <>
            <SketchBar sketch={sketch} book={book} playback={playback} reading={reading} />
            <SketchEditor
              key={sketch.id}
              sketch={sketch}
              book={book}
              playback={playback}
              reading={reading}
            />
          </>
        )}
      </div>
    </div>
  );
}
