import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SketchMenuItem } from './SketchMenu';
import { SketchMenu } from './SketchMenu';
import { useMenuButton } from './useMenuButton';

/** The menu with its keys and focus, as the screen holds them. */
function Held({ items }: { items: SketchMenuItem[] }) {
  return <SketchMenu items={items} menu={useMenuButton(items.length)} />;
}

function menu(disabled = false) {
  const actions = { copy: vi.fn(), duplicate: vi.fn(), remove: vi.fn() };
  render(
    <Held
      items={[
        { label: '複製する', onSelect: actions.duplicate },
        { label: 'コード進行をコピー', onSelect: actions.copy, disabled },
        { label: '消す', onSelect: actions.remove },
      ]}
    />,
  );
  return { actions, button: screen.getByRole('button', { name: 'スケッチの操作' }) };
}

const item = (name: string) => screen.getByRole('menuitem', { name });

describe('SketchMenu', () => {
  it('opens on the first item when pressed, and closes when pressed again', () => {
    const { button } = menu();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'スケッチの操作' })).toBeInTheDocument();
    expect(item('複製する')).toHaveFocus();
    fireEvent.click(button);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens on the last item with ↑, and moves round the items with the arrows, Home and End', () => {
    const { button } = menu();
    fireEvent.keyDown(button, { key: 'ArrowUp' });
    expect(item('消す')).toHaveFocus();
    fireEvent.keyDown(item('消す'), { key: 'ArrowDown' });
    expect(item('複製する')).toHaveFocus();
    fireEvent.keyDown(item('複製する'), { key: 'ArrowUp' });
    expect(item('消す')).toHaveFocus();
    fireEvent.keyDown(item('消す'), { key: 'Home' });
    expect(item('複製する')).toHaveFocus();
    fireEvent.keyDown(item('複製する'), { key: 'End' });
    expect(item('消す')).toHaveFocus();
  });

  it('opens with ↓ and closes back to the button with Esc', () => {
    const { button } = menu();
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(item('複製する')).toHaveFocus();
    fireEvent.keyDown(item('複製する'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('closes with Tab and with a press outside', () => {
    const { button } = menu();
    fireEvent.click(button);
    fireEvent.keyDown(item('複製する'), { key: 'Tab' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    // Tab goes on from the button, not from the item that went.
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('does an item, then closes back to the button', () => {
    const { actions, button } = menu();
    fireEvent.click(button);
    fireEvent.click(item('コード進行をコピー'));
    expect(actions.copy).toHaveBeenCalledTimes(1);
    expect(actions.duplicate).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('keeps a disabled item in place but does not do it', () => {
    const { actions, button } = menu(true);
    fireEvent.click(button);
    expect(item('コード進行をコピー')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.keyDown(item('複製する'), { key: 'ArrowDown' });
    expect(item('コード進行をコピー')).toHaveFocus();
    fireEvent.click(item('コード進行をコピー'));
    expect(actions.copy).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
});
