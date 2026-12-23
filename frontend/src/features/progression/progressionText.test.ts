import { describe, expect, it } from 'vitest';
import type { Slot } from '@/shared/api/client';
import { progressionText } from './progressionText';
import { CHORD_BEATS } from './sketchbook';

const chord = (name: string): Slot => ({ chord: name, beats: CHORD_BEATS });
const rest: Slot = { content: 'none', beats: CHORD_BEATS };
const empty: Slot = { content: 'unchosen', beats: CHORD_BEATS };

function text(slots: Slot[], key = 'C', tempo = 96, name = '夜の散歩') {
  return progressionText({ name, progression: { key, slots }, tempo });
}

describe('progressionText', () => {
  it.each<[string, Slot[], string]>([
    ['four bars on one line', ['C', 'G', 'Am', 'F'].map(chord), '| C | G | Am | F |'],
    [
      'a fifth bar on the next line',
      ['C', 'G', 'Am', 'F', 'C'].map(chord),
      '| C | G | Am | F |\n| C |',
    ],
    [
      'eight bars on two full lines',
      ['C', 'G', 'Am', 'F', 'Dm7', 'G7', 'C', 'C'].map(chord),
      '| C | G | Am | F |\n| Dm7 | G7 | C | C |',
    ],
    ['a rest as N.C.', [chord('C'), rest], '| C | N.C. |'],
    ['an empty slot as the tile says', [chord('C'), empty], '| C | 空き |'],
    [
      'signs and tensions as the tile shows them',
      ['F♯m7(♭5)', 'B♭maj7(9)', 'G7(9,13)', 'C/E'].map(chord),
      '| F♯m7(♭5) | B♭maj7(9) | G7(9,13) | C/E |',
    ],
    ['a name typed before #358 as it was kept', [chord('Dm9')], '| Dm9 |'],
  ])('%s', (_, slots, bars) => {
    expect(text(slots)).toBe(`夜の散歩（キー C major、テンポ 96）\n${bars}`);
  });

  it('writes the name, key and tempo of the sketch', () => {
    expect(text([chord('E♭')], 'E♭', 72, 'サビの案')).toBe(
      'サビの案（キー E♭ major、テンポ 72）\n| E♭ |',
    );
  });

  it('writes only the first line for a sketch with no slots', () => {
    expect(text([])).toBe('夜の散歩（キー C major、テンポ 96）');
  });
});
