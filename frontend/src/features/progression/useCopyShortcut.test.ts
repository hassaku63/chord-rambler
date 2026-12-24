import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCopyShortcut } from './useCopyShortcut';

/** Presses the copy keys of a platform that is not Apple's, as the test's browser says. */
function pressCopy(target: EventTarget = document.body, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'c',
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.innerHTML = '';
});

describe('useCopyShortcut', () => {
  it('copies on the copy keys while nothing is chosen, instead of the browser', () => {
    const copy = vi.fn();
    const { result } = renderHook(() => useCopyShortcut(true, copy));
    expect(result.current).toEqual({ label: 'Ctrl+C', keys: 'Control+C' });
    const event = pressCopy();
    expect(copy).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves the keys to the browser while text is chosen', () => {
    const copy = vi.fn();
    renderHook(() => useCopyShortcut(true, copy));
    const words = document.createElement('p');
    words.textContent = 'C G Am F';
    document.body.append(words);
    document.getSelection()?.selectAllChildren(words);
    const event = pressCopy();
    expect(copy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves the keys to the browser in a field', () => {
    const copy = vi.fn();
    renderHook(() => useCopyShortcut(true, copy));
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    const event = pressCopy(field);
    expect(copy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('does nothing for a sketch with no slots', () => {
    const copy = vi.fn();
    renderHook(() => useCopyShortcut(false, copy));
    const event = pressCopy();
    expect(copy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('takes only the copy keys of the platform', () => {
    const copy = vi.fn();
    renderHook(() => useCopyShortcut(true, copy));
    pressCopy(document.body, { ctrlKey: false, metaKey: true });
    pressCopy(document.body, { shiftKey: true });
    pressCopy(document.body, { key: 'v' });
    pressCopy(document.body, { repeat: true });
    expect(copy).not.toHaveBeenCalled();
  });

  it('takes the key of C on a layout that types no Latin letter there, and not a Latin j there', () => {
    const copy = vi.fn();
    renderHook(() => useCopyShortcut(true, copy));
    pressCopy(document.body, { key: 'j', code: 'KeyC' });
    expect(copy).not.toHaveBeenCalled();
    pressCopy(document.body, { key: 'с', code: 'KeyC' });
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it('takes ⌘C on an Apple device', () => {
    const agent = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Macintosh)');
    try {
      const copy = vi.fn();
      const { result } = renderHook(() => useCopyShortcut(true, copy));
      expect(result.current).toEqual({ label: '⌘C', keys: 'Meta+C' });
      pressCopy();
      expect(copy).not.toHaveBeenCalled();
      pressCopy(document.body, { ctrlKey: false, metaKey: true });
      expect(copy).toHaveBeenCalledTimes(1);
    } finally {
      agent.mockRestore();
    }
  });

  it('stops listening when the screen goes', () => {
    const copy = vi.fn();
    const { unmount } = renderHook(() => useCopyShortcut(true, copy));
    unmount();
    pressCopy();
    expect(copy).not.toHaveBeenCalled();
  });
});
