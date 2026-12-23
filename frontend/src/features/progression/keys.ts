/**
 * Whether a key press is the letter: by the character it types, or, when that
 * is not a Latin letter (a Cyrillic layout, say), by the key's place (#366).
 * A layout that types another Latin letter there, as Dvorak does, keeps the
 * letter it types.
 */
export function isLetterKey(event: { key: string; code: string }, letter: string): boolean {
  const key = event.key.toLowerCase();
  if (/^[a-z]$/.test(key)) {
    return key === letter;
  }
  return event.code === `Key${letter.toUpperCase()}`;
}
