/**
 * Whether a key press is the letter: by the character it types, or, when that
 * is a letter of another script (a Cyrillic layout, say: one character beyond
 * ASCII), by the key's place (#366). A layout that types another Latin letter
 * or a sign there, as Dvorak does (j on C, ; on Z), keeps what it types, and
 * so does a key that types no character (Dead, Process).
 */
export function isLetterKey(event: { key: string; code: string }, letter: string): boolean {
  const key = event.key.toLowerCase();
  if (/^[a-z]$/.test(key)) {
    return key === letter;
  }
  // One character beyond ASCII (a surrogate pair counts as one).
  return /^\P{ASCII}$/u.test(event.key) && event.code === `Key${letter.toUpperCase()}`;
}
