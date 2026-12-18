import type { RefObject } from 'react';
import { useEffect } from 'react';

/** A box in the coordinates of the window, as getBoundingClientRect gives it. */
export type Box = { left: number; top: number; right: number; bottom: number };
type Scroll = { left: number; top: number };

/** The space kept between the target and the edge of the view it is brought into. */
const MARGIN = 16;

/**
 * The scroll along one axis that brings [start, end] into [viewStart, viewEnd]
 * with the margin: past the start, or too long to fit, it shows its start;
 * past the end, its end.
 */
function along(viewStart: number, viewEnd: number, start: number, end: number, at: number): number {
  const tooLong = end - start + 2 * MARGIN > viewEnd - viewStart;
  if (start - MARGIN < viewStart || (tooLong && end + MARGIN > viewEnd)) {
    return at + start - MARGIN - viewStart;
  }
  if (end + MARGIN > viewEnd) {
    return at + end + MARGIN - viewEnd;
  }
  return at;
}

/**
 * The scroll of a view that brings the target into it, moving as little as it
 * can; a target wider or taller than the view shows its start.
 */
export function scrollToShow(view: Box, target: Box, scroll: Scroll): Scroll {
  return {
    left: along(view.left, view.right, target.left, target.right, scroll.left),
    top: along(view.top, view.bottom, target.top, target.bottom, scroll.top),
  };
}

/** What brings the target in again when it changes: the main line and its answers. */
export type KeepInViewWhen = {
  /** The number of slots: adding, putting in and removing. */
  slots: number;
  /** The readings, whose words on the edges widen the line when they come. */
  readings: unknown;
  /** Whether the next answer is awaited: the branches change when it comes. */
  busy: boolean;
};

/**
 * Brings the target into the view by scrolling the view only, not the page
 * (docs/architecture/screen.md, 枝), whenever the line or its answers change;
 * other redraws leave the view where the user scrolled it. Null does nothing.
 * Without motion: the scroll is set, not animated.
 */
export function useKeepInView(
  view: RefObject<HTMLElement | null>,
  target: RefObject<HTMLElement | null> | undefined,
  when: KeepInViewWhen | null,
): void {
  const on = when !== null;
  const slots = when?.slots;
  const readings = when?.readings;
  const busy = when?.busy;
  useEffect(() => {
    const v = view.current;
    const t = target?.current;
    if (!on || !v || !t) {
      return;
    }
    const next = scrollToShow(v.getBoundingClientRect(), t.getBoundingClientRect(), {
      left: v.scrollLeft,
      top: v.scrollTop,
    });
    v.scrollTo({ left: next.left, top: next.top, behavior: 'instant' });
  }, [view, target, on, slots, readings, busy]);
}
