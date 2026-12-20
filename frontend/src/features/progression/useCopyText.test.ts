import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCopyText, type WriteText } from './useCopyText';

function copied(write: WriteText, text = '| C |') {
  return renderHook(({ value }) => useCopyText(value, write), { initialProps: { value: text } });
}

describe('useCopyText', () => {
  it('writes the text at once, in the press, and says it was copied', async () => {
    const write = vi.fn<WriteText>(() => Promise.resolve());
    const { result } = copied(write);
    expect(result.current.note).toEqual({ state: 'idle' });
    await act(async () => {
      result.current.copy();
      // Before anything is awaited: Firefox and Safari write only right after the press.
      expect(write).toHaveBeenCalledWith('| C |');
      await Promise.resolve();
    });
    expect(result.current.note).toEqual({ state: 'copied' });
  });

  it('keeps the text to copy by hand when the browser refuses', async () => {
    const write = vi.fn<WriteText>(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const { result } = copied(write);
    await act(async () => {
      result.current.copy();
      await Promise.resolve();
    });
    expect(result.current.note).toEqual({ state: 'failed', text: '| C |' });
  });

  it('keeps the text to copy by hand when there is no clipboard', async () => {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    try {
      const { result } = renderHook(() => useCopyText('| C |'));
      await act(async () => {
        result.current.copy();
        await Promise.resolve();
      });
      expect(result.current.note).toEqual({ state: 'failed', text: '| C |' });
    } finally {
      if (clipboard === undefined) {
        Reflect.deleteProperty(navigator, 'clipboard');
      } else {
        Object.defineProperty(navigator, 'clipboard', clipboard);
      }
    }
  });

  it('says it failed when writing throws', () => {
    const write = vi.fn<WriteText>(() => {
      throw new Error('no');
    });
    const { result } = copied(write);
    act(() => result.current.copy());
    expect(result.current.note).toEqual({ state: 'failed', text: '| C |' });
  });

  it('forgets the note once the text changes', async () => {
    const write = vi.fn<WriteText>(() => Promise.resolve());
    const { result, rerender } = copied(write);
    await act(async () => {
      result.current.copy();
      await Promise.resolve();
    });
    rerender({ value: '| C | G |' });
    expect(result.current.note).toEqual({ state: 'idle' });
  });

  it('does nothing when the answer comes after the screen is gone', async () => {
    let finish: () => void = () => undefined;
    const write = vi.fn<WriteText>(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { result, unmount } = copied(write);
    act(() => result.current.copy());
    unmount();
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(write).toHaveBeenCalledTimes(1);
  });
});
