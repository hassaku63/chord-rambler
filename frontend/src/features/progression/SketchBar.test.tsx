import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SketchBar } from './SketchBar';
import type { Sketch } from './sketchbook';
import type { LoopPlayback } from './useLoopPlayback';
import type { SketchbookState } from './useSketchbook';

const sketch: Sketch = {
  id: 's1',
  name: '夜の散歩',
  progression: { key: 'C', slots: [{ chord: 'C', beats: 4 }] },
  tempo: 96,
  updatedAt: 1,
};
const TEXT = '夜の散歩（キー C major、テンポ 96）\n| C |';

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  // The browser refuses to write, so that the field to copy by hand shows.
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: () => Promise.reject(new Error('no')) },
    configurable: true,
  });
});

afterEach(() => {
  if (clipboard === undefined) {
    Reflect.deleteProperty(navigator, 'clipboard');
  } else {
    Object.defineProperty(navigator, 'clipboard', clipboard);
  }
});

/** The bar, after the browser refused the copy: the field to copy by hand is open. */
async function refused() {
  render(
    <SketchBar
      sketch={sketch}
      book={{ canUndo: false } as unknown as SketchbookState}
      playback={{ playing: null, loop: true } as unknown as LoopPlayback}
      reading={{ state: 'waiting' }}
    />,
  );
  const menuButton = screen.getByRole('button', { name: 'スケッチの操作' });
  fireEvent.click(menuButton);
  fireEvent.click(screen.getByRole('menuitem', { name: 'コード進行をコピー' }));
  const field = await screen.findByRole('textbox', { name: 'コピーするコード進行' });
  expect(field).toHaveValue(TEXT);
  return { menuButton, field, note: screen.getByRole('status') };
}

describe('SketchBar, the field to copy by hand (#366)', () => {
  it('goes when it is copied from, says it was copied and gives the focus to the menu', async () => {
    const { menuButton, field, note } = await refused();
    const setData = vi.fn();
    fireEvent.copy(field, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith('text/plain', TEXT);
    expect(screen.queryByRole('textbox', { name: 'コピーするコード進行' })).not.toBeInTheDocument();
    expect(note).toHaveTextContent('コピーしました');
    expect(menuButton).toHaveFocus();
  });

  it('goes with Esc, saying nothing, and gives the focus to the menu', async () => {
    const { menuButton, field, note } = await refused();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'コピーするコード進行' })).not.toBeInTheDocument();
    expect(note).toBeEmptyDOMElement();
    expect(menuButton).toHaveFocus();
  });
});
