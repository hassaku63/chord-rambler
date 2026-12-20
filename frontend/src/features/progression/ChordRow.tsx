import type { MouseEvent } from 'react';
import { useEffect, useRef } from 'react';
import type { ProgressionReading, Slot, SlotReading } from '@/shared/api/client';
import { TERMS, wordFor } from './terms';
import type { ReadingState } from './useProgressionReading';
import { FUNCTION_WORK } from './words';

type ChordSlot = Extract<SlotReading, { content: 'chord' }>;

function chordReading(slot: SlotReading | undefined): ChordSlot | null {
  return slot?.content === 'chord' ? slot : null;
}

/** How many chords a row holds before it wraps: four bars, one phrase of the engine. */
const ROW_LENGTH = 4;

/**
 * The reading of the whole sketch as values in a line, not a sentence: the
 * functions in order (T S D T), the cadences, and the chords outside the key.
 */
export function summaryOf(reading: ProgressionReading): {
  functions: string;
  cadences: string[];
  outside: number;
} {
  const chords = reading.slots.map(chordReading);
  return {
    functions: chords
      .map((c) => (c === null ? '・' : (wordFor(TERMS.functionMark, c.reading.function) ?? '－')))
      .join(' '),
    cadences: chords.flatMap((c) => {
      const word = c === null ? null : wordFor(TERMS.cadence, c.cadence.cadence);
      return word === null ? [] : [word];
    }),
    outside: chords.filter((c) => c !== null && c.reading.kind !== 'diatonic').length,
  };
}

/** The one line of values above the row; nothing while the sketch is empty or not read. */
export function Summary({ reading }: { reading: ReadingState }) {
  if (reading.state !== 'read' || reading.reading.slots.length === 0) {
    return null;
  }
  const { functions, cadences, outside } = summaryOf(reading.reading);
  return (
    <dl className="sk-summary" aria-label="進行の読み">
      <div>
        <dt>機能の並び</dt>
        <dd>{functions}</dd>
      </div>
      <div>
        <dt>終止</dt>
        <dd>{cadences.length === 0 ? 'なし' : cadences.join('、')}</dd>
      </div>
      <div>
        <dt>ダイアトニックでないコード</dt>
        <dd>{outside}</dd>
      </div>
    </dl>
  );
}

type TileProps = {
  slot: Slot;
  index: number;
  reading: ChordSlot | null;
  selected: boolean;
  sounding: boolean;
  /** Whether a chord follows, so that the resolution toward it can show. */
  followed: boolean;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
};

/** The words a tile shows, from the chord's reading; none while it is not read. */
function wordsOf(reading: ChordSlot | null, followed: boolean) {
  if (reading === null) {
    return { fn: 'none', work: null, roman: '', kind: null, cadence: null, resolution: null };
  }
  const fn = reading.reading.function;
  const kind = wordFor(TERMS.kind, reading.reading.kind);
  return {
    fn,
    work: FUNCTION_WORK[fn as keyof typeof FUNCTION_WORK] ?? null,
    roman: reading.roman?.numeral ?? '',
    kind: kind === TERMS.kind.diatonic ? null : kind,
    cadence: wordFor(TERMS.cadence, reading.cadence.cadence),
    resolution: followed ? wordFor(TERMS.resolution, reading.resolution.resolution) : null,
  };
}

function Tile(props: TileProps) {
  const { slot, index, reading, selected, sounding, followed, onSelect, onRemove } = props;
  const { fn, work, roman, kind, cadence, resolution } = wordsOf(reading, followed);
  const name = slot.chord ?? (slot.content === 'none' ? '休み' : '空き');
  return (
    <li className="sk-cell">
      <button
        type="button"
        className={`sk-tile sk-fn-${fn}`}
        aria-pressed={selected}
        aria-current={sounding ? 'true' : undefined}
        data-index={index}
        onClick={() => onSelect(index)}
      >
        <span className="sk-sr">{index + 1} 番目 </span>
        <span className="sk-tile-name">{name}</span>
        <span className="sk-tile-roman">{roman}</span>
        <span className="sk-tile-work">
          {work}
          {work !== null && <small>{wordFor(TERMS.function, fn)}</small>}
        </span>
        {kind !== null && <span className="sk-tile-kind">{kind}</span>}
      </button>
      {selected && (
        // Outside the tile's button, so that taking the chord out is its own target (#330).
        <button
          type="button"
          className="sk-tile-remove"
          aria-label={`${index + 1} 番目の ${name} を消す`}
          title="消す"
          onClick={() => onRemove(index)}
        >
          ×
        </button>
      )}
      {resolution !== null && (
        <span className={`sk-res sk-res-${reading?.resolution.resolution ?? ''}`}>
          {resolution}
        </span>
      )}
      {cadence !== null && <span className="sk-cadence">{cadence}</span>}
    </li>
  );
}

/**
 * The box after the last chord: chosen, the palette adds after the last
 * (#341). It is no chord, so that playing and reading leave it out.
 */
function AddBox({ at, selected, onAdd }: { at: number; selected: boolean; onAdd: () => void }) {
  return (
    <li className="sk-cell">
      <button
        type="button"
        className="sk-add"
        aria-pressed={selected}
        aria-label={`${at + 1} 番目に足す`}
        onClick={onAdd}
      >
        <span className="sk-add-mark" aria-hidden="true">
          ＋
        </span>
        <span className="sk-add-word" aria-hidden="true">
          足す
        </span>
      </button>
    </li>
  );
}

type RowProps = {
  slots: Slot[];
  reading: ReadingState;
  /** The chord chosen, or null for the ＋ after the last. */
  selected: number | null;
  sounding: number | null;
  onSelect: (index: number) => void;
  /** Chooses the ＋, so that the palette adds after the last chord. */
  onAdd: () => void;
  /** Takes out the chord at the index; only the chosen tile offers it. */
  onRemove: (index: number) => void;
};

/**
 * The sketch's chords in time order, four to a line, and the ＋ after them.
 * A tile shows the chord, its Roman numeral and the work of its function; the
 * reading's resolution shows after the chord that moves, and its cadence
 * under the chord it ends on.
 */
export function ChordRow(props: RowProps) {
  const { slots, reading, selected, sounding, onSelect, onAdd, onRemove } = props;
  const read = reading.state === 'read' ? reading.reading.slots : [];
  // The places of the chords, and one more for the ＋.
  const rows: number[][] = [];
  for (let i = 0; i <= slots.length; i++) {
    if (i % ROW_LENGTH === 0) {
      rows.push([]);
    }
    rows.at(-1)?.push(i);
  }
  return (
    <div className="sk-rows" aria-label="コードの並び" role="group">
      {rows.map((indexes) => (
        <ol key={indexes[0]} className="sk-row" start={(indexes[0] ?? 0) + 1}>
          {indexes.map((i) =>
            i === slots.length ? (
              <AddBox key="add" at={i} selected={selected === null} onAdd={onAdd} />
            ) : (
              <Tile
                key={i}
                slot={slots[i] ?? { beats: 4 }}
                index={i}
                reading={chordReading(read[i])}
                selected={selected === i}
                sounding={sounding === i}
                followed={i < slots.length - 1}
                onSelect={onSelect}
                onRemove={onRemove}
              />
            ),
          )}
        </ol>
      ))}
    </div>
  );
}

/**
 * The scroll of a line that brings a box at `left` of `width` into its view
 * of `view`, moving as little as it can (as `inline: 'nearest'` does).
 */
export function inSight(scroll: number, view: number, left: number, width: number): number {
  if (left < scroll) {
    return left;
  }
  if (left + width > scroll + view) {
    return left + width - view;
  }
  return scroll;
}

/** A press on the strip keeps the focus where it is, so that the keys of the editing area work. */
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

type StripProps = {
  slots: Slot[];
  /** The chord chosen, or null for the ＋ after the last. */
  selected: number | null;
  onSelect: (index: number) => void;
  onAdd: () => void;
};

/**
 * The chord row again, as the chord names and the ＋ in one thin line, for a
 * narrow screen once the row has gone up out of the window (#342): the chosen
 * box and the palette show together, and a tap chooses another. It is a
 * shortcut for the pointer only; the keys and assistive technology keep the
 * row itself, so it is hidden from them.
 */
export function ChordStrip({ slots, selected, onSelect, onAdd }: StripProps) {
  const strip = useRef<HTMLDivElement>(null);
  // The chosen box scrolls into the strip when the strip shows and when another is chosen.
  useEffect(() => {
    const line = strip.current;
    const chosen = line?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (line && chosen) {
      line.scrollLeft = inSight(
        line.scrollLeft,
        line.clientWidth,
        chosen.offsetLeft,
        chosen.offsetWidth,
      );
    }
  }, [selected, slots.length]);
  return (
    <div className="sk-strip" aria-hidden="true" ref={strip}>
      {slots.map((slot, i) => (
        <button
          key={i}
          type="button"
          tabIndex={-1}
          onMouseDown={keepFocus}
          aria-pressed={selected === i}
          onClick={() => onSelect(i)}
        >
          {slot.chord ?? (slot.content === 'none' ? '休み' : '空き')}
        </button>
      ))}
      <button
        type="button"
        className="sk-strip-add"
        tabIndex={-1}
        onMouseDown={keepFocus}
        aria-pressed={selected === null}
        onClick={onAdd}
      >
        ＋
      </button>
    </div>
  );
}
