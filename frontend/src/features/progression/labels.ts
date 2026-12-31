import type { Candidate, SlotCandidate, SlotReading, Variation } from '@/shared/api/client';
import { PARALLEL_MINOR, TARGET_NUMERALS, TERMS, rootMotionWord, wordFor } from './terms';

/** One label of the detailed view: what it is about, its word, and its basis. */
export type LabelRow = { term: string; word: string; basis: string };

/** The word of a basis, which the screen shows in its mark (〔流儀〕). */
export function basisWord(basis: string): string {
  return wordFor(TERMS.basis, basis) ?? basis;
}

function row(term: string, word: string | null, basis: string): LabelRow[] {
  return word === null ? [] : [{ term, word, basis: basisWord(basis) }];
}

/** A sentence of an explanation as the screen shows it: its text as the server gives it, and the word of its basis. */
export type SentenceLine = { text: string; basis: string };

type Sentence = Candidate['explanation']['mechanism'][number];

function sentenceLine(sentence: Sentence): SentenceLine {
  return { text: sentence.text, basis: basisWord(sentence.basis) };
}

/** The brief of a candidate, for its branch; none when the server gives none. */
export function briefLine(candidate: Candidate): SentenceLine | undefined {
  const { brief } = candidate.explanation;
  return brief && sentenceLine(brief);
}

/** The sentences of the mechanism of a candidate, in the order the server gives them. */
export function mechanismLines(candidate: Candidate): SentenceLine[] {
  return candidate.explanation.mechanism.map(sentenceLine);
}

/** The main reading of a chord, as a slot with a chord, a candidate and a variation carry it. */
type ChordReading = Candidate['reading'];

function borrowedFrom(reading: ChordReading): string | null {
  if (reading.fromParallelMinor) {
    return PARALLEL_MINOR;
  }
  const modes = reading.modes.map((mode) => wordFor(TERMS.mode, mode) ?? mode);
  return modes.length === 0 ? null : modes.join('、');
}

function chordRows(reading: ChordReading): LabelRow[] {
  const target =
    reading.target === undefined ? null : (TARGET_NUMERALS[reading.target] ?? `${reading.target}`);
  return [
    ...row('種別', wordFor(TERMS.kind, reading.kind), reading.basis),
    ...row('機能', wordFor(TERMS.function, reading.function), reading.basis),
    ...row('借用元', borrowedFrom(reading), reading.basis),
    ...row('向かう先', target, reading.basis),
  ];
}

/** The members of a chord from the root, joined by spaces (構成音 C E G); none for a chord with no notes. */
function membersRows(members: Candidate['members']): LabelRow[] {
  return row('構成音', members.notes.length === 0 ? null : members.notes.join(' '), members.basis);
}

/** What the notes outside the key are called, in the detailed view and in the variations' marks. */
const OUT_OF_KEY = 'ダイアトニックでない音';

/** The notes outside the key, joined in the order the server gives them; null when there are none. */
function outOfKeyWord(label: { notes: string[] } | undefined): string | null {
  return label === undefined || label.notes.length === 0 ? null : label.notes.join('、');
}

/** The labels of a slot, in the order the detailed view lists them. */
export function labelRows(slot: SlotReading): LabelRow[] {
  const { roleFit } = slot;
  const fit = roleFit ? row('役割に合うか', wordFor(TERMS.fit, roleFit.fit), roleFit.basis) : [];
  if (slot.content !== 'chord') {
    return fit;
  }
  const { members, reading, resolution, cadence, tensionCautions, outOfKey } = slot;
  const cautions = tensionCautions.cautions
    .map((c) => `${c.tension}（${c.chordTone} の半音上）`)
    .join('、');
  return [
    ...membersRows(members),
    ...chordRows(reading),
    // Named by where it goes, so that the term is not the word again (解決 解決).
    ...row('次のコードへ', wordFor(TERMS.resolution, resolution.resolution), resolution.basis),
    ...row('終止', wordFor(TERMS.cadence, cadence.cadence), cadence.basis),
    ...(cautions ? row('テンションの注意', cautions, tensionCautions.basis) : []),
    ...(outOfKey ? row(OUT_OF_KEY, outOfKeyWord(outOfKey), outOfKey.basis) : []),
    ...fit,
  ];
}

/** The Roman numeral of a slot with a chord, when the chord has one. */
export function numeralOf(slot: SlotReading | undefined): string | undefined {
  return slot?.content === 'chord' ? slot.roman?.numeral : undefined;
}

/** The mark of a role fit, with what it is about (役割に合うか 合わない). */
function fitMark(roleFit: SlotReading['roleFit']): string | undefined {
  return roleFit && `役割に合うか ${wordFor(TERMS.fit, roleFit.fit) ?? roleFit.fit}`;
}

/** The short marks of a chord's reading: kind and function. */
export function readingMarks(reading: ChordReading): string[] {
  const marks = [wordFor(TERMS.kind, reading.kind), wordFor(TERMS.functionMark, reading.function)];
  return marks.filter((mark): mark is string => typeof mark === 'string');
}

/**
 * The short marks of a variation: kind, function, and the notes it has
 * outside the key (調の外の音 A♭), when it has any.
 */
export function variationMarks(variation: Variation): string[] {
  const marks = [
    ...readingMarks(variation.reading),
    about(OUT_OF_KEY, outOfKeyWord(variation.outOfKey)),
  ];
  return marks.filter((mark): mark is string => typeof mark === 'string');
}

/** The short marks on a slot's card: kind, function, resolution or cadence, and role fit. */
export function cardMarks(slot: SlotReading): string[] {
  const chord =
    slot.content === 'chord'
      ? [
          ...readingMarks(slot.reading),
          wordFor(TERMS.resolution, slot.resolution.resolution),
          wordFor(TERMS.cadence, slot.cadence.cadence),
        ]
      : [];
  const marks = [...chord, fitMark(slot.roleFit)];
  return marks.filter((mark): mark is string => typeof mark === 'string');
}

/**
 * The words the line from one slot to the next carries: how the chord before
 * goes on to the next (a reading's resolution looks forward), and the cadence
 * of the slot after. None for "nothing to name" or a slot with no chord.
 */
export function edgeWords(
  before: SlotReading | undefined,
  after: SlotReading | undefined,
): string[] {
  const words = [
    before?.content === 'chord' ? wordFor(TERMS.resolution, before.resolution.resolution) : null,
    after?.content === 'chord' ? wordFor(TERMS.cadence, after.cadence.cadence) : null,
  ];
  return words.filter((word): word is string => word !== null);
}

/**
 * The grade of a move between functions with the style it is limited to
 * (「クラシックでは、より少ない」, #114), or null when it names none.
 */
export function preferenceWord(preference: NonNullable<Candidate['preference']>): string | null {
  const grade = wordFor(TERMS.preference, preference.preference);
  return grade === null ? null : `${wordFor(TERMS.style, preference.style) ?? ''}では、${grade}`;
}

/** The move between functions a preference is about (トニック → サブドミナント). */
function moveOf(preference: NonNullable<Candidate['preference']>): string {
  const from = wordFor(TERMS.function, preference.from) ?? preference.from;
  const to = wordFor(TERMS.function, preference.to) ?? preference.to;
  return `${from} → ${to}`;
}

/**
 * The short marks of a candidate: function, root motion, common tones,
 * resolution, cadence and preference. Its kind is the heading of its group.
 */
export function candidateMarks(candidate: Candidate): string[] {
  const { reading, rootMotion, commonTones, resolution, cadence, preference } = candidate;
  const marks = [
    wordFor(TERMS.functionMark, reading.function),
    rootMotion && `根音の動き ${rootMotionWord(rootMotion.interval)}`,
    commonTones && `共通音 ${commonTones.count}`,
    resolution && wordFor(TERMS.resolution, resolution.resolution),
    cadence && wordFor(TERMS.cadence, cadence.cadence),
    preference && preferenceWord(preference),
  ];
  return marks.filter((mark): mark is string => typeof mark === 'string');
}

/**
 * The labels of a candidate, in the order its detailed view lists them; the
 * resolution of the chord before it under the term given.
 */
function rowsOf(candidate: Candidate, resolutionTerm: string): LabelRow[] {
  const { members, rootMotion, commonTones, resolution, cadence, preference } = candidate;
  const grade = preference && preferenceWord(preference);
  return [
    ...membersRows(members),
    ...chordRows(candidate.reading),
    ...(rootMotion ? row('根音の動き', rootMotionWord(rootMotion.interval), rootMotion.basis) : []),
    ...(commonTones ? row('共通音', `${commonTones.count}`, commonTones.basis) : []),
    ...(resolution
      ? row(resolutionTerm, wordFor(TERMS.resolution, resolution.resolution), resolution.basis)
      : []),
    ...(cadence ? row('終止', wordFor(TERMS.cadence, cadence.cadence), cadence.basis) : []),
    ...(preference && grade
      ? row('よく使われるか', `${moveOf(preference)}、${grade}`, preference.basis)
      : []),
  ];
}

/** The labels of a candidate for the slot after the last. */
export function candidateRows(candidate: Candidate): LabelRow[] {
  return rowsOf(candidate, '末尾から');
}

/**
 * The labels of a branch of the footprint: a candidate after the slot before
 * the one it is beside, which is no longer the last.
 */
export function footprintRows(candidate: Candidate): LabelRow[] {
  return rowsOf(candidate, '前のコードから');
}

/** A word with what it is about (次のコードへ 解決), or null when there is no word. */
function about(what: string, word: string | null): string | null {
  return word === null ? null : `${what} ${word}`;
}

/**
 * The short marks of a candidate for a slot to fill: those of a candidate,
 * then how it goes on to the next slot, the cadence of the next slot, and its
 * role fit.
 */
export function slotCandidateMarks(candidate: SlotCandidate): string[] {
  const { nextResolution, nextCadence, roleFit } = candidate;
  const marks = [
    ...candidateMarks(candidate),
    nextResolution && about('次のコードへ', wordFor(TERMS.resolution, nextResolution.resolution)),
    nextCadence && about('次のコード', wordFor(TERMS.cadence, nextCadence.cadence)),
    fitMark(roleFit),
  ];
  return marks.filter((mark): mark is string => typeof mark === 'string');
}

/** The labels of a candidate for a slot to fill, the conditions it does not meet last. */
export function slotCandidateRows(candidate: SlotCandidate): LabelRow[] {
  const { nextResolution, nextCadence, roleFit } = candidate;
  const unmet = roleFit?.unmet.map((id) => wordFor(TERMS.unmet, id) ?? id).join('、');
  return [
    ...rowsOf(candidate, '前のコードから'),
    ...(nextResolution
      ? row(
          '次のコードへ',
          wordFor(TERMS.resolution, nextResolution.resolution),
          nextResolution.basis,
        )
      : []),
    ...(nextCadence
      ? row('次のコードの終止', wordFor(TERMS.cadence, nextCadence.cadence), nextCadence.basis)
      : []),
    ...(roleFit ? row('役割に合うか', wordFor(TERMS.fit, roleFit.fit), roleFit.basis) : []),
    ...(roleFit && unmet ? row('合わない理由', unmet, roleFit.basis) : []),
  ];
}
