import type { Sketch } from './sketchbook';

/** How many bars go on one line of the copied text (#360: for reading, not a phrase). */
const BARS_PER_LINE = 4;

/**
 * What a slot is written as in the copied text: a chord as the tile shows it,
 * a rest as N.C. (no chord), an empty slot as the tile's word (#360).
 */
function bar(slot: Sketch['progression']['slots'][number]): string {
  if (slot.chord !== undefined) {
    return slot.chord;
  }
  return slot.content === 'none' ? 'N.C.' : '空き';
}

/**
 * The sketch as plain text to copy (#360): its name, key (as the screen
 * writes it, C major: #366) and tempo on the first line, then the bars four to a line between bar lines.
 */
export function progressionText(sketch: Pick<Sketch, 'name' | 'progression' | 'tempo'>): string {
  const lines = [`${sketch.name}（キー ${sketch.progression.key} major、テンポ ${sketch.tempo}）`];
  const bars = sketch.progression.slots.map(bar);
  for (let i = 0; i < bars.length; i += BARS_PER_LINE) {
    lines.push(`| ${bars.slice(i, i + BARS_PER_LINE).join(' | ')} |`);
  }
  return lines.join('\n');
}
