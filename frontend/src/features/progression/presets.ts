/**
 * The patterns a sketch can start from, written in Roman numerals so that
 * they read in any key; the server gives the chord names (useKeyChords).
 * They carry no names and no moods. The name of a stock progression comes
 * from the reading, which matches the chords against the catalogue
 * (docs/architecture/theory-conventions.md, 9), and shows under the chord row
 * (docs/architecture/screen.md, 「名前は型でなく読みが付ける」; #405).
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
