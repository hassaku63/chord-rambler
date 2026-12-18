import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { marksLine } from '@/test/marks';
import { Marks } from './Marks';

describe('Marks', () => {
  it('puts each mark in an element of its own, so that none wraps inside', () => {
    render(<Marks marks={['ダイアトニック', 'S', '役割に合うか 合う']} />);
    expect(screen.getByText('役割に合うか 合う').tagName).toBe('SPAN');
    expect(screen.getByText('ダイアトニック')).toBeInTheDocument();
    expect(screen.getByText(marksLine('ダイアトニック S 役割に合うか 合う'))).toBeInTheDocument();
  });
});
