import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';

/** The items drawn now, in order: the menu's count is the menu as drawn. */
function drawn(items: (HTMLButtonElement | null)[]): HTMLButtonElement[] {
  return items.filter((item): item is HTMLButtonElement => item !== null);
}

/**
 * The keys and focus of a menu button, after the WAI-ARIA Authoring Practices
 * Menu Button pattern (#361). Pressing the button, Enter, Space or ↓ opens the
 * menu on its first item, ↑ on its last. In the menu ↑ ↓ move round the items,
 * Home and End go to the ends, Esc closes it back to the button, Tab closes it
 * and goes on from the button, and a press outside closes it.
 */
export function useMenuButton() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  // The end of the menu to focus once it is drawn.
  const want = useRef<'first' | 'last'>('first');

  const focusItem = (index: number) => {
    const live = drawn(items.current);
    live[(index + live.length) % live.length]?.focus();
  };
  const show = (end: 'first' | 'last') => {
    want.current = end;
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) {
      button.current?.focus();
    }
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const live = drawn(items.current);
    (want.current === 'first' ? live[0] : live[live.length - 1])?.focus();
    const outside = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !root.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      show(e.key === 'ArrowDown' ? 'first' : 'last');
    }
  };
  const onMenuKey = (e: KeyboardEvent) => {
    const at = drawn(items.current).findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: at + 1,
      ArrowUp: at - 1,
      Home: 0,
      End: -1,
    };
    const to = moves[e.key];
    if (to !== undefined) {
      e.preventDefault();
      focusItem(to);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab') {
      // The focus leaves from the button, so that Tab goes on from there in
      // every browser, not from the item that is about to go.
      close(true);
    }
  };

  return {
    open,
    id,
    root,
    button,
    close,
    toggle: () => (open ? close(false) : show('first')),
    onButtonKey,
    onMenuKey,
    itemRef: (index: number) => (item: HTMLButtonElement | null) => {
      items.current[index] = item;
    },
  };
}
