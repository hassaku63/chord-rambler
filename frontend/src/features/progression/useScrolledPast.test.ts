import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useScrolledPast } from './useScrolledPast';

/** An element whose top the test moves by hand. */
function placed(top: number) {
  const element = document.createElement('div');
  const at = { top };
  element.getBoundingClientRect = () => ({ top: at.top }) as DOMRect;
  return { element, at };
}

describe('useScrolledPast', () => {
  it('is true only while the top of the element is above the window, on scroll and resize', () => {
    const { element, at } = placed(120);
    const { result, unmount } = renderHook(() => useScrolledPast({ current: element }));
    expect(result.current).toBe(false);
    at.top = -40;
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(true);
    // From above the window straight to below it: not past.
    at.top = 900;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(false);
    unmount();
    at.top = -40;
    window.dispatchEvent(new Event('scroll'));
    expect(result.current).toBe(false);
  });

  it('is false while there is no element', () => {
    const { result } = renderHook(() => useScrolledPast({ current: null }));
    expect(result.current).toBe(false);
  });
});
