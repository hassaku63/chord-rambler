/**
 * The patterns a sketch can start from, written in Roman numerals so that
 * they read in any key; the server gives the chord names (useKeyChords).
 * They carry no names and no moods: a name needs its defining features and a
 * source (docs/architecture/explanations.md, error 4), which the catalogue of
 * conventions does not have yet (#15).
 */
export const PRESETS: readonly (readonly string[])[] = [
  ['I', 'V', 'vi', 'IV'],
  ['I', 'vi', 'IV', 'V'],
  ['IV', 'V', 'iii', 'vi'],
  ['vi', 'IV', 'V', 'I'],
  ['I', 'IV', 'V', 'I'],
  ['ii7', 'V7', 'Imaj7', 'vi7'],
  ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'],
];
