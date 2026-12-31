import type { ClipboardEvent } from 'react';
import { useState } from 'react';

/** What came of the last copy, for the text it was made for. */
export type CopyNote = { state: 'idle' } | { state: 'copied' } | { state: 'failed'; text: string };

/** Writes the text to the clipboard; throws or rejects when the page may not. */
export type WriteText = (text: string) => Promise<void>;

const writeToClipboard: WriteText = (text) => {
  // Older browsers and pages that are not a secure context have no clipboard.
  const clipboard = (navigator as Partial<Navigator>).clipboard;
  if (clipboard === undefined) {
    return Promise.reject(new Error('no clipboard'));
  }
  return clipboard.writeText(text);
};

const IDLE: CopyNote = { state: 'idle' };

/**
 * Copies the text to the clipboard (#361). `copy` writes at once, inside the
 * press that called it, because Firefox and Safari write only right after the
 * user's action. The note says whether it was copied; when it was not, it
 * holds the text so that the screen can show it to copy by hand.
 *
 * The note is dropped as soon as the text changes, and does not come back if
 * the text changes back. Each copy first empties the note, so that copying
 * again says so again, and a field shown after a refusal is drawn afresh.
 */
export function useCopyText(text: string, write: WriteText = writeToClipboard) {
  const [note, setNote] = useState<CopyNote>(IDLE);
  const [noted, setNoted] = useState(text);
  if (noted !== text) {
    setNoted(text);
    setNote(IDLE);
  }
  const copy = () => {
    const target = text;
    // An answer for a text that has changed since says nothing.
    const done = (next: CopyNote) => () => {
      setNote((current) => (current === pending ? next : current));
    };
    const pending: CopyNote = { state: 'idle' };
    setNote(pending);
    let written: Promise<void>;
    try {
      written = write(target);
    } catch {
      done({ state: 'failed', text: target })();
      return;
    }
    written.then(done({ state: 'copied' }), done({ state: 'failed', text: target }));
  };
  /**
   * The field shown after a refusal was copied from by hand (#366): the text
   * chosen in it is written by the page, so that it is copied even though the
   * field goes, and the note says it was copied. False when nothing is chosen.
   */
  const copiedByHand = (e: ClipboardEvent<HTMLTextAreaElement>): boolean => {
    const field = e.currentTarget;
    const chosen = field.value.slice(field.selectionStart, field.selectionEnd);
    if (chosen === '') {
      return false;
    }
    e.clipboardData.setData('text/plain', chosen);
    e.preventDefault();
    setNote({ state: 'copied' });
    return true;
  };
  /** The field shown after a refusal is put away without copying. */
  const dismiss = () => setNote(IDLE);
  return { note, copy, copiedByHand, dismiss };
}
