import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom lays nothing out and has no scrollTo on elements; the canvas keeps the
// branches in view with it (keepInView.ts), which only a real browser can show.
Element.prototype.scrollTo = vi.fn();

afterEach(() => {
  cleanup();
});
