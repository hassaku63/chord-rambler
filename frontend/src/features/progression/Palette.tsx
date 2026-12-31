import { useState } from 'react';
import type { Candidate, SlotCandidate } from '@/shared/api/client';
import { TERMS, basisTitle, wordFor } from './terms';
import type { TypedNote } from './useTypedChord';
import { KEY_TRIADS, OUTSIDE_KINDS } from './words';

/** What a pad needs of a candidate, whether it is for the next chord or for one in place. */
export type PadChord = Pick<Candidate, 'chord' | 'roman' | 'members' | 'explanation'> & {
  branch?: Candidate['branch'];
};

export type PaletteGroups = { kind: string; candidates: (Candidate | SlotCandidate)[] }[];

/** The pads in their places: the seven of the key, two outside it, and the rest. */
export function arrange(groups: PaletteGroups): {
  inKey: (PadChord | null)[];
  outside: PadChord[];
  more: PadChord[];
} {
  const all = groups.flatMap((g) => g.candidates.map((c) => ({ kind: g.kind, c })));
  const diatonic = all.filter((x) => x.kind === 'diatonic').map((x) => x.c);
  const inKey = KEY_TRIADS.map((n) => diatonic.find((c) => c.roman.numeral === n) ?? null);
  // One from each group outside the key: the branch the engine chose, else the first.
  const outside = OUTSIDE_KINDS.flatMap((kind) => {
    const group = all.filter((x) => x.kind === kind).map((x) => x.c as PadChord);
    const pick = group.find((c) => c.branch !== undefined) ?? group[0];
    return pick === undefined ? [] : [pick];
  });
  const shown = new Set([...inKey, ...outside]);
  const more = all.map((x) => x.c as PadChord).filter((c) => !shown.has(c));
  return { inKey, outside, more };
}

/**
 * The mark of a chord the engine chose for its function among the next
 * chords (docs/architecture/theory-conventions.md, 8): "S の代表". Only the
 * seats of a function have one; the screen adds no reason of its own (#332).
 */
export function representativeOf(chord: PadChord): Representative | null {
  const seat = chord.branch?.seat;
  // Only the seats of a function have a mark; wordFor would pass any other seat through.
  const marks: Readonly<Record<string, string | null>> = TERMS.functionMark;
  const mark = seat !== undefined && Object.hasOwn(marks, seat) ? marks[seat] : null;
  if (seat === undefined || mark === null || mark === undefined) {
    return null;
  }
  // The word shown stays (#321); the hover and the reader say what it means (#375).
  return {
    label: `${mark} の代表`,
    meaning: `エンジンが${wordFor(TERMS.function, seat) ?? seat}の中から選んだ 1 つ`,
  };
}

/** The mark of a pad the engine chose for a function, and what the mark means. */
export type Representative = { label: string; meaning: string };

/** Whether the palette adds a chord after the last, or puts one in place of a chord. */
export type PaletteMode =
  { kind: 'add'; at: number } | { kind: 'replace'; index: number; name: string };

/** The engine's one word for the pad, with the mark of its basis (explanations.md, 枝の一言). */
function Brief({ brief }: { brief: PadChord['explanation']['brief'] }) {
  if (brief === undefined) {
    return <span className="sk-pad-brief" />;
  }
  return (
    <span className="sk-pad-brief">
      {brief.text}
      <span className="sk-basis" title={basisTitle(brief.basis)}>
        {wordFor(TERMS.basis, brief.basis) ?? brief.basis}
      </span>
    </span>
  );
}

type PadProps = {
  chord: PadChord;
  /** The engine's choice for a function, shown only on the seven chords of the key. */
  representative: Representative | null;
  digit?: number | undefined;
  take: string;
  trying: boolean;
  onTry: (chord: PadChord) => void;
  onTake: (chord: PadChord) => void;
};

function Pad({ chord, representative, digit, take, trying, onTry, onTake }: PadProps) {
  const name = chord.chord.name;
  return (
    <li className="sk-pad" data-trying={trying || undefined}>
      <button
        type="button"
        className="sk-pad-try"
        onClick={() => onTry(chord)}
        onDoubleClick={() => onTake(chord)}
      >
        {digit !== undefined && (
          <kbd className="sk-pad-digit" aria-hidden="true">
            {digit}
          </kbd>
        )}
        <span className="sk-pad-name">{name}</span>
        <span className="sk-pad-roman">{chord.roman.numeral}</span>
        <Brief brief={chord.explanation.brief} />
        {representative !== null && (
          <>
            <span className="sk-pad-rep" title={representative.meaning}>
              {representative.label}
            </span>
            <span className="sk-sr">（{representative.meaning}）</span>
          </>
        )}
        <span className="sk-sr">を聴く</span>
      </button>
      <button type="button" className="sk-pad-take" onClick={() => onTake(chord)}>
        <span className="sk-sr">{name} を</span>
        {take}
      </button>
    </li>
  );
}

type PaletteProps = {
  mode: PaletteMode;
  groups: PaletteGroups | null;
  busy: boolean;
  trying: string | null;
  onTry: (chord: PadChord) => void;
  onTake: (chord: PadChord) => void;
  /** Resolves with whether the typed chord went in; the field keeps the text otherwise. */
  onTyped: (name: string) => Promise<boolean>;
  /** What the field says under it: the name as the engine wrote it, or why nothing went in. */
  typedNote: TypedNote;
  onTypedEdit: () => void;
};

/** The sentence under the field for a typed chord name (#357). */
function typedSentence(note: TypedNote): { status: string; alert: string } {
  switch (note.kind) {
    case 'rewritten':
      return { status: `${note.from} を ${note.to} と書きました`, alert: '' };
    case 'refused':
      return { status: '', alert: `${note.name} は読めません。例: Dm7、Cm7(9)、G13` };
    case 'unreachable':
      return { status: '', alert: 'サーバーにつながりません。' };
    default:
      return { status: '', alert: '' };
  }
}

/**
 * The chords to try and take. The seven of the key keep their places (and
 * the keys 1 to 7), so that the hand learns them; each says in a word what it
 * would do here, as the engine reads it.
 */
export function Palette({
  mode,
  groups,
  busy,
  trying,
  onTry,
  onTake,
  onTyped,
  typedNote,
  onTypedEdit,
}: PaletteProps) {
  const [typed, setTyped] = useState('');
  const waiting = typedNote.kind === 'waiting';
  const sentence = typedSentence(typedNote);
  const take = mode.kind === 'add' ? '足す' : '替える';
  const heading =
    mode.kind === 'add'
      ? `つぎのコード（${mode.at + 1} 番目に足す）`
      : `${mode.index + 1} 番目の ${mode.name} を替える`;
  const { inKey, outside, more } = arrange(groups ?? []);
  const pad = (chord: PadChord, digit?: number) => (
    <Pad
      key={chord.chord.name}
      chord={chord}
      representative={digit === undefined || mode.kind !== 'add' ? null : representativeOf(chord)}
      digit={digit}
      take={take}
      trying={trying === chord.chord.name}
      onTry={onTry}
      onTake={onTake}
    />
  );
  return (
    <section className="sk-palette" aria-labelledby="sk-palette-heading" aria-busy={busy}>
      <h2 id="sk-palette-heading">{heading}</h2>
      {groups === null ? (
        <p className="sk-note">コードを読み込んでいます。</p>
      ) : (
        <>
          <h3>ダイアトニック</h3>
          <ul className="sk-pads sk-pads-key">
            {inKey.map((chord, i) => (chord === null ? null : pad(chord, i + 1)))}
          </ul>
          {outside.length > 0 && (
            <>
              <h3>ダイアトニックでない</h3>
              <ul className="sk-pads">{outside.map((chord) => pad(chord))}</ul>
            </>
          )}
          <details className="sk-more">
            <summary>もっと見る（{more.length}）</summary>
            <ul className="sk-pads sk-pads-small">{more.map((chord) => pad(chord))}</ul>
          </details>
        </>
      )}
      <form
        className="sk-typed"
        onSubmit={(event) => {
          event.preventDefault();
          const name = typed.trim();
          if (name !== '' && !waiting) {
            void onTyped(name).then((took) => {
              // Only what went in leaves the field, not what was typed since.
              if (took) {
                setTyped((now) => (now.trim() === name ? '' : now));
              }
            });
          }
        }}
      >
        <label>
          コード名で入れる
          <input
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              onTypedEdit();
            }}
            placeholder="例: Csus4"
            autoComplete="off"
            aria-invalid={typedNote.kind === 'refused' || undefined}
            aria-describedby={sentence.alert !== '' ? 'sk-typed-alert' : undefined}
          />
        </label>
        {/* aria-disabled, not disabled: the focus stays on the button that was pressed. */}
        <button type="submit" aria-disabled={waiting || undefined}>
          {take}
        </button>
      </form>
      {/* Both lines are there from the start, so that what comes into them is read (#357). */}
      <p className="sk-typed-note" role="status">
        {sentence.status}
      </p>
      <p className="sk-typed-note" id="sk-typed-alert" role="alert">
        {sentence.alert}
      </p>
    </section>
  );
}
