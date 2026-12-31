import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { placesOf, Stocks } from './Stocks';
import type { ReadingState } from './useProgressionReading';

const source = {
  url: 'https://openmusictheory.github.io/popRockHarmony-pachelbel.html',
  title: 'Open Music Theory, The Pachelbel progression',
};

const doowop = {
  url: 'https://openmusictheory.github.io/popRockHarmony-dooWop.html',
  title: 'Open Music Theory, The "50s doo-wop" progression',
};

function readingWith(stocks: unknown[]): ReadingState {
  return { state: 'read', reading: { slots: [], stocks } } as unknown as ReadingState;
}

describe('Stocks', () => {
  it('names each stock progression with its bars, its basis and its source as a link', () => {
    render(
      <Stocks
        reading={readingWith([
          { basis: 'convention', first: 0, last: 7, name: 'Pachelbel', variant: false, source },
          {
            basis: 'convention',
            first: 8,
            last: 11,
            name: '50s doo-wop',
            variant: true,
            source: doowop,
          },
        ])}
      />,
    );
    const list = screen.getByRole('list', { name: '定番の進行' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.textContent.split('慣習')[0])).toEqual([
      'Pachelbel（1〜8 番目）',
      '50s doo-wop（9〜12 番目）',
    ]);
    const link = within(list).getByRole('link', {
      name: 'Open Music Theory, The Pachelbel progression（新しいタブで開く）',
    });
    expect(link.getAttribute('href')).toBe(source.url);
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('shows nothing while the reading finds no stock progression, or is not read', () => {
    const { container, rerender } = render(<Stocks reading={readingWith([])} />);
    expect(container.textContent).toBe('');
    rerender(<Stocks reading={{ state: 'waiting' }} />);
    expect(container.textContent).toBe('');
  });

  it('keeps the line while a changed sketch is read again, and drops it when the reading fails', () => {
    const stock = {
      basis: 'convention',
      first: 0,
      last: 3,
      name: 'Pachelbel',
      variant: true,
      source,
    };
    const { container, rerender } = render(<Stocks reading={readingWith([stock])} />);
    rerender(<Stocks reading={{ state: 'waiting' }} />);
    expect(container.textContent).toContain('Pachelbel（1〜4 番目）');
    rerender(<Stocks reading={{ state: 'unreachable' }} />);
    expect(container.textContent).toBe('');
  });
});

describe('placesOf', () => {
  it('counts the places from 1, and says one place once', () => {
    expect([placesOf(0, 3), placesOf(2, 2)]).toEqual(['1〜4 番目', '3 番目']);
  });
});
