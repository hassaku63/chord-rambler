import { useEffect, useRef, useState } from 'react';
import { isLetterKey } from './keys';

/** The copy keys of the platform: what the menu shows and what it says to assistive tech. */
export type CopyKeys = { label: string; keys: string };

const APPLE: CopyKeys = { label: '⌘C', keys: 'Meta+C' };
const OTHERS: CopyKeys = { label: 'Ctrl+C', keys: 'Control+C' };

/** ⌘C on Apple's devices (iPadOS can say it is a Mac), Ctrl+C elsewhere. */
function platformKeys(): CopyKeys {
  return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? APPLE : OTHERS;
}

/** Whether the focus is where text is typed, so that the copy keys copy that text. */
function inField(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  return element.isContentEditable || element.closest('input, select, textarea') !== null;
}

/** Whether the page has text chosen, so that the copy keys copy it. */
function hasSelection(): boolean {
  const selection = document.getSelection();
  return selection !== null && !selection.isCollapsed;
}

/**
 * The copy keys as a shortcut for copying the progression (#362): ⌘C or
 * Ctrl+C on the sketch screen, while no text is chosen and the focus is not in
 * a field, calls `copy` in the key press, the same way as the menu does
 * (the owner's choice on #362, because WebKit may fire no copy event while
 * nothing is chosen). Anything else is left to the browser's own
 * copy. Nothing is done while `enabled` is false (a sketch with no slots).
 */
export function useCopyShortcut(enabled: boolean, copy: () => void): CopyKeys {
  const [keys] = useState(platformKeys);
  const latest = useRef({ enabled, copy });
  useEffect(() => {
    latest.current = { enabled, copy };
  });
  useEffect(() => {
    const apple = keys === APPLE;
    const onKey = (e: KeyboardEvent) => {
      const command = apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      if (
        !command ||
        e.shiftKey ||
        e.altKey ||
        e.repeat ||
        e.isComposing ||
        !isLetterKey(e, 'c') ||
        !latest.current.enabled ||
        hasSelection() ||
        inField(document.activeElement)
      ) {
        return;
      }
      e.preventDefault();
      latest.current.copy();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [keys]);
  return keys;
}
