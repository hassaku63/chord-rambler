import { useEffect, useRef, useState } from 'react';

/** What came of the last copy, for the text it was made for. */
export type CopyNote = { state: 'idle' } | { state: 'copied' } | { state: 'failed'; text: string };

type Kept = { state: 'copied' | 'failed'; text: string };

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

/**
 * Copies the text to the clipboard (#361). `copy` writes at once, inside the
 * press that called it, because Firefox and Safari write only right after the
 * user's action. The note says whether it was copied; when it was not, it
 * holds the text so that the screen can show it to copy by hand. A note is
 * for the text it was made for: once the text changes, the note is idle again.
 */
export function useCopyText(text: string, write: WriteText = writeToClipboard) {
  const [kept, setKept] = useState<Kept | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const copy = () => {
    const target = text;
    const done = (state: Kept['state']) => () => {
      if (alive.current) {
        setKept({ state, text: target });
      }
    };
    let written: Promise<void>;
    try {
      written = write(target);
    } catch {
      done('failed')();
      return;
    }
    written.then(done('copied'), done('failed'));
  };
  let note: CopyNote = { state: 'idle' };
  if (kept !== null && kept.text === text) {
    note = kept.state === 'copied' ? { state: 'copied' } : { state: 'failed', text };
  }
  return { note, copy };
}
