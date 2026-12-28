import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { Progression } from '@/shared/api/client';
import type { DetailSubject } from './ChordDetail';
import type { LabelRow } from './labels';
import { spokenBarName } from './progressionText';
import { labelRows } from './labels';
import type { PadChord, PaletteGroups, PaletteMode } from './Palette';
import { arrange } from './Palette';
import type { LoopPlayback } from './useLoopPlayback';
import { useNextCandidates } from './useNextCandidates';
import type { ReadingState } from './useProgressionReading';
import type { SketchbookState } from './useSketchbook';
import { isLetterKey } from './keys';
import type { SlotCandidatesState } from './useSlotCandidates';
import { useSlotCandidates } from './useSlotCandidates';

/** Whether a key press comes from a field where letters and digits are typed. */
function fromField(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  return target.closest('input, select, textarea') !== null;
}

/** What a key pressed in the editing area asks for, or null for a key it does not use. */
export type KeyCommand =
  | { kind: 'undo' }
  | { kind: 'pad'; place: number }
  | { kind: 'release' }
  | { kind: 'step'; step: -1 | 1 }
  | { kind: 'remove' };

export function commandOf(event: KeyboardEvent): KeyCommand | null {
  if (fromField(event) || event.altKey) {
    return null;
  }
  if (event.metaKey || event.ctrlKey) {
    return isLetterKey(event, 'z') && !event.shiftKey ? { kind: 'undo' } : null;
  }
  const digit = Number(event.key);
  if (Number.isInteger(digit) && digit >= 1 && digit <= 7) {
    return { kind: 'pad', place: digit - 1 };
  }
  switch (event.key) {
    case 'Escape':
      return { kind: 'release' };
    case 'ArrowLeft':
      return { kind: 'step', step: -1 };
    case 'ArrowRight':
      return { kind: 'step', step: 1 };
    case 'Delete':
    case 'Backspace':
      return { kind: 'remove' };
    default:
      return null;
  }
}

/**
 * The box chosen after an arrow key: a chord, or null for the ＋ after the
 * last chord, which the arrows reach as one more box (#341).
 */
export function stepped(index: number | null, count: number, step: -1 | 1): number | null {
  const to = Math.min(count, Math.max(0, (index ?? count) + step));
  return to === count ? null : to;
}

/**
 * The notes the chord at the place sounds: its members as the reading spells
 * them, and its bass from the name after the slash (C/B♭), as the engine
 * counts common tones (relation.CommonTones). Null for no place, a rest or a
 * blank, or while the sketch is not read.
 */
export function soundingAt(
  at: number,
  progression: Progression,
  reading: ReadingState,
): string[] | null {
  const slot = reading.state === 'read' ? reading.reading.slots[at] : undefined;
  if (slot?.content !== 'chord') {
    return null;
  }
  const bass = progression.slots[at]?.chord?.split('/')[1];
  return bass === undefined ? slot.members.notes : [...slot.members.notes, bass];
}

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ALTERS: Record<string, number> = { '♯': 1, '♭': -1, '𝄪': 2, '𝄫': -2 };

/**
 * The pitch class of a spelled note (C♯ and D♭ are 1): the members repeat the
 * sign (F♯♯), the chord names write 𝄪 and 𝄫
 * (docs/architecture/theory-conventions.md, 6). Null for a name it does not
 * read.
 */
export function pitchClassOf(note: string): number | null {
  // Array.from splits by code point: 𝄪 and 𝄫 lie outside the basic plane.
  const [letter, ...alters] = Array.from(note);
  let pc = letter === undefined ? undefined : LETTERS[letter];
  for (const alter of alters) {
    const step = ALTERS[alter];
    if (pc === undefined || step === undefined) {
      return null;
    }
    pc += step;
  }
  return pc === undefined ? null : (pc + 12) % 12;
}

/**
 * The notes held from the chord before: those of a pitch class the chord
 * before sounds too, as the engine counts its common tones (C♯ after D♭ is
 * held; #348). None when there is no chord before.
 */
export function heldFrom(members: string[], before: string[] | null): string[] {
  if (before === null) {
    return [];
  }
  const sounding = new Set(before.map(pitchClassOf));
  return members.filter((note) => {
    const pc = pitchClassOf(note);
    return pc !== null && sounding.has(pc);
  });
}

/**
 * The rows' names as the sketch screen says them (#375): the rows are shared
 * with the earlier screen, which is frozen and keeps its words.
 */
const SCREEN_TERMS: Readonly<Record<string, string>> = {
  次の枠へ: '次のコードへ',
  調の外の音: 'ダイアトニックでない音',
  借り先: '借用元',
};

/** A row with its name as the sketch screen says it. */
export function onScreen(row: LabelRow): LabelRow {
  const term = Object.hasOwn(SCREEN_TERMS, row.term) ? SCREEN_TERMS[row.term] : undefined;
  return { ...row, term: term ?? row.term };
}

/** A chord heard to try it: a pad of the palette, or a variation of the chord chosen. */
export type HeardChord = Pick<PadChord, 'chord' | 'members'> & {
  explanation: Pick<PadChord['explanation'], 'mechanism' | 'impression'>;
};

/**
 * What the panel explains: the chord last heard (a pad or a variation), else
 * the chord chosen. The chord chosen says what it says as a candidate for its
 * place when it is one, else what its reading says (#382).
 */
export function detailOf(
  heard: HeardChord | null,
  index: number | null,
  progression: Progression,
  reading: ReadingState,
  inPlace: SlotCandidatesState,
): DetailSubject | null {
  if (heard !== null) {
    const would =
      index === null
        ? `${progression.slots.length + 1} 番目に足すなら`
        : `${index + 1} 番目に替えるなら`;
    // Added, it follows the last chord; put in place, the chord before the one chosen.
    const at = index === null ? progression.slots.length - 1 : index - 1;
    const before = soundingAt(at, progression, reading);
    return {
      title: `${heard.chord.name}（${would}）`,
      members: heard.members.notes,
      held: heldFrom(heard.members.notes, before),
      sentences: heard.explanation.mechanism,
      impressions: heard.explanation.impression,
      rows: [],
    };
  }
  return index === null ? null : chosenOf(index, progression, reading, inPlace);
}

/**
 * The sentences of the chord where it is: those of the same chord as a candidate for its
 * place, which say more (the root motion, the common tones), else those of its reading.
 */
function explanationAt(
  name: string,
  chord: { explanation: HeardChord['explanation'] } | undefined,
  inPlace: SlotCandidatesState,
): HeardChord['explanation'] | undefined {
  const same =
    inPlace.state === 'given'
      ? inPlace.groups.flatMap((g) => g.candidates).find((c) => c.chord.name === name)
      : undefined;
  return same?.explanation ?? chord?.explanation;
}

/** The chord chosen at the index, as detailOf explains it. */
function chosenOf(
  index: number,
  progression: Progression,
  reading: ReadingState,
  inPlace: SlotCandidatesState,
): DetailSubject {
  const slot = reading.state === 'read' ? reading.reading.slots[index] : undefined;
  const slotAt = progression.slots[index];
  const name = slotAt?.chord ?? '';
  const chord = slot?.content === 'chord' ? slot : undefined;
  const explanation = explanationAt(name, chord, inPlace);
  const members = chord?.members.notes ?? [];
  return {
    title: `${slotAt === undefined ? name : spokenBarName(slotAt)}（${index + 1} 番目）`,
    members,
    held: heldFrom(members, soundingAt(index - 1, progression, reading)),
    sentences: explanation?.mechanism ?? null,
    impressions: explanation?.impression ?? [],
    rows:
      slot === undefined
        ? []
        : labelRows(slot)
            .filter((r) => r.term !== '構成音')
            .map(onScreen),
  };
}

/**
 * The editing of the open sketch: the chord chosen (or none, for the ＋ that
 * adds after the last), the palette's candidates for it, what was heard last, and the
 * keys of the editing area.
 */
export function useSketchEditor(
  book: SketchbookState,
  progression: Progression,
  reading: ReadingState,
  playback: LoopPlayback,
) {
  const [selected, setSelected] = useState<number | null>(null);
  // The pad or variation last heard, with the progression it was heard in: its sentences hold
  // only there.
  const [heardIn, setHeard] = useState<{ chord: HeardChord; in: Progression } | null>(null);
  const heard = heardIn !== null && heardIn.in === progression ? heardIn.chord : null;
  const { slots } = progression;
  const index = selected !== null && selected < slots.length ? selected : null;
  const next = useNextCandidates(progression);
  const inPlace = useSlotCandidates(progression, index);
  const chosen = index === null ? null : (slots[index]?.chord ?? null);
  const placed = index === null ? undefined : slots[index];

  const mode: PaletteMode =
    index === null
      ? { kind: 'add', at: slots.length }
      : { kind: 'replace', index, name: placed === undefined ? '' : spokenBarName(placed) };
  const given = index === null ? next.candidates : inPlace.candidates;
  const groups: PaletteGroups | null = given.state === 'given' ? given.groups : null;
  // While the answer for the latest change is on its way, the pads shown are the last ones.
  const busy = index === null ? next.busy : inPlace.busy;

  const tryChord = (name: string) =>
    index === null ? playback.tryAfter(name) : playback.tryIn(index, name);
  const take = (name: string) => {
    tryChord(name);
    setHeard(null);
    if (index === null) {
      book.add(name);
    } else {
      book.replace(index, name);
    }
  };
  const select = (i: number | null) => {
    setSelected(i);
    setHeard(null);
    if (i !== null) {
      playback.playChord(i);
    }
  };

  /** Does what the key asks; true when it used the key. */
  const command = (c: KeyCommand): boolean => {
    if (c.kind === 'undo') {
      book.undo();
      return true;
    }
    if (c.kind === 'pad') {
      const pad = busy ? undefined : arrange(groups ?? []).inKey[c.place];
      if (pad) {
        take(pad.chord.name);
      }
      return pad !== null && pad !== undefined;
    }
    if (c.kind === 'release') {
      select(null);
      return false;
    }
    if (c.kind === 'step') {
      const to = stepped(index, slots.length, c.step);
      if (to !== index) {
        select(to);
      }
      return true;
    }
    if (index === null) {
      return false;
    }
    book.removeChord(index);
    setSelected(index > 0 ? index - 1 : null);
    // Heard in place of the chord taken out, it would come back, put one place off, on undo.
    setHeard(null);
    return true;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const c = commandOf(event);
    if (c !== null && command(c)) {
      event.preventDefault();
    }
  };

  return {
    index,
    chosen,
    mode,
    groups,
    busy,
    subject: detailOf(
      heard,
      index,
      progression,
      reading,
      inPlace.busy ? { state: 'waiting' } : inPlace.candidates,
    ),
    take,
    select,
    /**
     * Takes the chosen chord out, as Delete does (#330), and chooses the ＋, so
     * that the palette adds again (#337, #341); Delete chooses the chord before.
     */
    remove: () => {
      command({ kind: 'remove' });
      select(null);
    },
    /** Plays a pad or a variation where it would go, and explains it in the panel. */
    hear: (chord: HeardChord) => {
      tryChord(chord.chord.name);
      setHeard({ chord, in: progression });
    },
    onKeyDown,
  };
}

export type SketchEditor = ReturnType<typeof useSketchEditor>;
