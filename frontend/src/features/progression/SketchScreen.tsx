import { useEffect, useRef, useState } from 'react';
import type { Progression } from '@/shared/api/client';
import { Chain } from './Chain';
import { ChordDetail } from './ChordDetail';
import { ChordRow, ChordStrip } from './ChordRow';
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
import { useScrolledPast } from './useScrolledPast';
import type { SketchbookState } from './useSketchbook';
import { useSketchbook } from './useSketchbook';
import { useSketchEditor } from './useSketchEditor';
import { useTypedChord } from './useTypedChord';
import { useVariations } from './useVariations';
import { Variations } from './Variations';
import './sketch.css';

const NOTHING: Progression = { key: 'C', slots: [] };

type EditorProps = {
  sketch: Sketch;
  book: SketchbookState;
  playback: LoopPlayback;
  reading: ReadingState;
  /** The sketch was just started from a pattern or the dice: show the way to change a chord. */
  started: boolean;
};

/** The open sketch: its chords, the palette to try and take chords, and how the chord works. */
function SketchEditor({ sketch, book, playback, reading, started }: EditorProps) {
  const { progression } = sketch;
  const editor = useSketchEditor(book, progression, reading, playback);
  const area = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const past = useScrolledPast(row);
  // A sketch just opened takes the focus, so that the keys of the editing area work at once.
  useEffect(() => area.current?.focus(), []);
  const variations = useVariations(progression.key, editor.chosen);
  const typed = useTypedChord(progression.key, editor.take);
  const { index } = editor;
  // The way to change a chord shows until a tile is chosen or the sketch changes, and stays gone.
  const [first] = useState(progression);
  const [hinting, setHinting] = useState(started);
  if (hinting && (index !== null || progression !== first)) {
    setHinting(false);
  }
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
      <div ref={row}>
        <ChordRow
          slots={progression.slots}
          reading={reading}
          selected={index}
          sounding={playback.sounding}
          onSelect={(i) => editor.select(i === index ? null : i)}
          onAdd={() => editor.select(null)}
          onRemove={() => {
            editor.remove();
            // The button goes with the chord: the editing area keeps the keys working.
            area.current?.focus();
          }}
        />
      </div>
      {past && (
        <ChordStrip
          slots={progression.slots}
          selected={index}
          onSelect={(i) => editor.select(i === index ? null : i)}
          onAdd={() => editor.select(null)}
        />
      )}
      {progression.slots.length === 0 && (
        <p className="sk-hint">
          下のパレットでコードを押すと聴けます。「足す」か数字キー 1〜7 で並べます。
        </p>
      )}
      {hinting && (
        <p className="sk-hint">タイルを押して選ぶと、パレットでそのコードを替えられます。</p>
      )}
      <div className="sk-lower">
        <Palette
          mode={editor.mode}
          groups={editor.groups}
          busy={editor.busy}
          trying={playback.trying}
          onTry={editor.hear}
          onTake={(chord) => editor.take(chord.chord.name)}
          onTyped={typed.submit}
          typedNote={typed.note}
          onTypedEdit={typed.clear}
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
              {/* Keys only: an input that cannot hover (a touch screen) has no Esc or Delete (#343). */}
              <p className="sk-hint sk-keys">
                Esc で＋を選ぶと、末尾に足すに戻ります。Delete で消します。
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The id of the sketch just started from a pattern or the dice, until
 * another sketch opens (or the start panel shows): its editor shows the way
 * to change a chord (#322).
 */
function useJustStarted(id: string | null) {
  const [started, setStarted] = useState<string | null>(null);
  const [shown, setShown] = useState(id);
  if (id !== shown) {
    setShown(id);
    if (started !== id) {
      setStarted(null);
    }
  }
  return [started, setStarted] as const;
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
  const [started, setStarted] = useJustStarted(id);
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
              const created = book.create(key, chords);
              setStarted(chords.length > 0 ? created : null);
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
              started={started === sketch.id}
            />
          </>
        )}
      </div>
    </div>
  );
}
