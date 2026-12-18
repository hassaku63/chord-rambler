import { describe, expect, it } from 'vitest';
import { scrollToShow } from './keepInView';

const view = { left: 100, top: 100, right: 500, bottom: 400 };

describe('scrollToShow', () => {
  it('keeps the scroll when the target already shows', () => {
    const target = { left: 200, top: 150, right: 300, bottom: 250 };
    expect(scrollToShow(view, target, { left: 40, top: 10 })).toEqual({ left: 40, top: 10 });
  });

  it('scrolls right just far enough, with the margin, for a target past the right edge', () => {
    const target = { left: 520, top: 150, right: 620, bottom: 250 };
    // 620 - 500 = 120 past the edge, and 16 of margin.
    expect(scrollToShow(view, target, { left: 0, top: 0 })).toEqual({ left: 136, top: 0 });
  });

  it('scrolls back left for a target past the left edge', () => {
    const target = { left: 60, top: 150, right: 160, bottom: 250 };
    expect(scrollToShow(view, target, { left: 300, top: 0 })).toEqual({ left: 244, top: 0 });
  });

  it('scrolls down for a target below the bottom edge', () => {
    const target = { left: 200, top: 380, right: 300, bottom: 460 };
    expect(scrollToShow(view, target, { left: 0, top: 0 })).toEqual({ left: 0, top: 76 });
  });

  it('shows the start of a target wider than the view', () => {
    const target = { left: 600, top: 150, right: 1200, bottom: 250 };
    // The left edge, with the margin, comes to the left of the view.
    expect(scrollToShow(view, target, { left: 0, top: 0 })).toEqual({ left: 484, top: 0 });
  });
});
