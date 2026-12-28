import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DetailSubject } from './ChordDetail';
import { ChordDetail } from './ChordDetail';

const subject: DetailSubject = {
  title: 'C（4 番目）',
  members: ['C', 'E', 'G'],
  held: [],
  sentences: [{ basis: 'school', text: 'ダイアトニックの和音で、トニックとして働き、落ち着く。' }],
  impressions: [],
  rows: [],
};

const impression = {
  basis: 'association' as const,
  text: 'クラシックでは、正格終止は、終わったと感じられやすい。',
  style: 'classical' as const,
  source: { url: 'https://example.org/cadences', title: 'Cadences' },
};

describe('the impressions in the panel (#390)', () => {
  it('show apart under 響きの印象, with the mark 連想 and the source as a link', () => {
    render(<ChordDetail subject={{ ...subject, impressions: [impression] }} />);

    expect(screen.getByRole('heading', { name: '響きの印象' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: '響きの印象' });
    expect(within(list).getByText(/終わったと感じられやすい/)).toBeInTheDocument();
    expect(within(list).getByText('連想')).toHaveAttribute(
      'title',
      expect.stringContaining('連想'),
    );
    const link = within(list).getByRole('link', { name: /Cadences/ });
    expect(link).toHaveAttribute('href', 'https://example.org/cadences');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAccessibleName('Cadences（新しいタブで開く）');
  });

  it('show nothing, not even the heading, when the chord has none', () => {
    render(<ChordDetail subject={subject} />);

    expect(screen.queryByRole('heading', { name: '響きの印象' })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
