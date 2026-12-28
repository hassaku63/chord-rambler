import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Slot } from '@/shared/api/client';
import { ChordRow } from './ChordRow';
import type { ReadingState } from './useProgressionReading';

const g6 = {
  content: 'chord',
  chord: { basis: 'definition', name: 'G6' },
  roman: { basis: 'computation', numeral: 'V6' },
  members: { basis: 'definition', notes: ['G', 'B', 'D', 'E'] },
  reading: {
    basis: 'school',
    kind: 'diatonic',
    function: 'dominant',
    modes: [],
    fromParallelMinor: false,
  },
  resolution: { basis: 'school', resolution: 'none' },
  cadence: { basis: 'school', cadence: 'none' },
  tensionCautions: { basis: 'school', cautions: [] },
  explanation: { mechanism: [], impression: [] },
};

const slots = [
  { beats: 4, content: 'chord', chord: 'G6' },
  { beats: 4, content: 'none' },
] as Slot[];
const reading = {
  state: 'read',
  reading: { slots: [g6, { content: 'none' }] },
} as unknown as ReadingState;

function renderRow() {
  render(
    <ChordRow
      slots={slots}
      reading={reading}
      selected={null}
      sounding={null}
      onSelect={vi.fn()}
      onAdd={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
}

const tile = (at: number) => screen.getByRole('button', { name: new RegExp(`^${at} 番目(?!に)`) });

describe("a tile's Roman numeral (#394)", () => {
  it('says on hover that the numerals write no inversion', () => {
    renderRow();

    expect(within(tile(1)).getByText('V6')).toHaveAttribute(
      'title',
      'ローマ数字。転回形は書かない（I6 は 6 の和音）',
    );
  });

  it('has no hover where there is no numeral', () => {
    renderRow();

    expect(within(tile(2)).queryByTitle(/ローマ数字/)).toBeNull();
  });
});
