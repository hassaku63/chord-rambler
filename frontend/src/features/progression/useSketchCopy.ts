import type { ClipboardEvent, KeyboardEvent } from 'react';
import { useCopyShortcut } from './useCopyShortcut';
import { useCopyText } from './useCopyText';
import { useMenuButton } from './useMenuButton';

/** The items of the sketch's menu: duplicate, copy the progression, throw away. */
const MENU_ITEMS = 3;

/**
 * Copying the sketch's progression, from the sketch's menu, from the copy keys
 * and, after a refusal, from the field shown to copy by hand (#361, #362,
 * #366). It holds the menu too, so that copying from the keys while the menu is
 * open closes it as choosing the item does, and so that putting the field away
 * gives the focus back to the menu's button.
 */
export function useSketchCopy(text: string, empty: boolean) {
  const copied = useCopyText(text);
  const menu = useMenuButton(MENU_ITEMS);
  const keys = useCopyShortcut(!empty, () => {
    if (menu.open) {
      menu.close(true);
    }
    copied.copy();
  });
  const onFieldCopy = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (copied.copiedByHand(e)) {
      menu.button.current?.focus();
    }
  };
  const onFieldKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      copied.dismiss();
      menu.button.current?.focus();
    }
  };
  return { note: copied.note, copy: copied.copy, keys, menu, onFieldCopy, onFieldKey };
}
