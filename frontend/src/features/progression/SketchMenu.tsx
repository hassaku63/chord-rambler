import type { useMenuButton } from './useMenuButton';

/** Keys that do an item from anywhere: shown beside it, and named for assistive tech. */
export type MenuShortcut = { label: string; keys: string };

export type SketchMenuItem = {
  label: string;
  onSelect: () => void;
  /** Shown but not done; it keeps its place so that the menu does not move. */
  disabled?: boolean;
  /** Set a little apart from the items before it (an action that throws away). */
  apart?: boolean;
  /** The keys that do the same from anywhere on the screen, shown beside the label. */
  shortcut?: MenuShortcut;
};

/**
 * The sketch's less frequent actions behind one button, so that the bar does
 * not grow a button for each (#360, #361).
 */
export function SketchMenu({
  items,
  menu,
}: {
  items: SketchMenuItem[];
  /** The menu's keys and focus, held by the screen so that other ways in can close it. */
  menu: ReturnType<typeof useMenuButton>;
}) {
  const { open, id, root, button, close, toggle, onButtonKey, onMenuKey, itemRef } = menu;
  return (
    <div className="sk-menu" ref={root}>
      <button
        type="button"
        ref={button}
        className="sk-menu-button"
        aria-label="スケッチの操作"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
        onKeyDown={onButtonKey}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={id}
          role="menu"
          className="sk-menu-list"
          aria-label="スケッチの操作"
          onKeyDown={onMenuKey}
        >
          {items.map((item, index) => (
            <button
              key={item.label}
              type="button"
              ref={itemRef(index)}
              role="menuitem"
              tabIndex={-1}
              className={item.apart === true ? 'sk-menu-apart' : undefined}
              aria-keyshortcuts={item.shortcut?.keys}
              aria-disabled={item.disabled === true ? 'true' : undefined}
              onClick={() => {
                if (item.disabled !== true) {
                  close(true);
                  item.onSelect();
                }
              }}
            >
              {item.label}
              {item.shortcut !== undefined && (
                // Keys only: an input that cannot hover (a touch screen) has no keys (#343).
                <span className="sk-menu-key sk-keys" aria-hidden="true">
                  {item.shortcut.label}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
