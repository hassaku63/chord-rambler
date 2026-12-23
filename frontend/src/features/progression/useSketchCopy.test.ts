import { act, renderHook } from '@testing-library/react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSketchCopy } from './useSketchCopy';

const TEXT = '夜の散歩（キー C major、テンポ 96）\n| C | G |';

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

afterEach(() => {
  if (clipboard === undefined) {
    Reflect.deleteProperty(navigator, 'clipboard');
  } else {
    Object.defineProperty(navigator, 'clipboard', clipboard);
  }
  document.body.innerHTML = '';
});

/** The screen's copy, with a clipboard that refuses or takes the text. */
function sketchCopy(refuse = false) {
  const writeText = vi.fn(() => (refuse ? Promise.reject(new Error('no')) : Promise.resolve()));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const view = renderHook(() => useSketchCopy(TEXT, false));
  const button = document.createElement('button');
  document.body.append(button);
  view.result.current.menu.button.current = button;
  return { result: view.result, writeText, button };
}

/** A copy event from the field, with `chosen` of its text chosen. */
function fieldCopy(chosen: [number, number]) {
  const setData = vi.fn();
  const preventDefault = vi.fn();
  const event = {
    currentTarget: { value: TEXT, selectionStart: chosen[0], selectionEnd: chosen[1] },
    clipboardData: { setData },
    preventDefault,
  } as unknown as ClipboardEvent<HTMLTextAreaElement>;
  return { event, setData, preventDefault };
}

describe('useSketchCopy', () => {
  it('closes the open menu when the copy keys copy, as choosing the item does', async () => {
    const { result, writeText, button } = sketchCopy();
    act(() => result.current.menu.toggle());
    expect(result.current.menu.open).toBe(true);
    await act(async () => {
      document.body.dispatchEvent(
        new window.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }),
      );
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(result.current.menu.open).toBe(false);
    expect(button).toHaveFocus();
    expect(result.current.note).toEqual({ state: 'copied' });
  });

  it('puts the field away when it is copied from by hand, and says it was copied', async () => {
    const { result, button } = sketchCopy(true);
    await act(async () => {
      result.current.copy();
      await Promise.resolve();
    });
    expect(result.current.note).toEqual({ state: 'failed', text: TEXT });
    const { event, setData, preventDefault } = fieldCopy([0, TEXT.length]);
    act(() => result.current.onFieldCopy(event));
    expect(setData).toHaveBeenCalledWith('text/plain', TEXT);
    expect(preventDefault).toHaveBeenCalled();
    expect(result.current.note).toEqual({ state: 'copied' });
    expect(button).toHaveFocus();
  });

  it('leaves the field when nothing in it is chosen', async () => {
    const { result } = sketchCopy(true);
    await act(async () => {
      result.current.copy();
      await Promise.resolve();
    });
    const { event, setData } = fieldCopy([3, 3]);
    act(() => result.current.onFieldCopy(event));
    expect(setData).not.toHaveBeenCalled();
    expect(result.current.note.state).toBe('failed');
  });

  it('puts the field away with Esc, saying nothing', async () => {
    const { result, button } = sketchCopy(true);
    await act(async () => {
      result.current.copy();
      await Promise.resolve();
    });
    const preventDefault = vi.fn();
    act(() =>
      result.current.onFieldKey({
        key: 'Escape',
        preventDefault,
      } as unknown as KeyboardEvent<HTMLTextAreaElement>),
    );
    expect(preventDefault).toHaveBeenCalled();
    expect(result.current.note).toEqual({ state: 'idle' });
    expect(button).toHaveFocus();
  });
});
