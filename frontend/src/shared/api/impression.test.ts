import { describe, expect, it } from 'vitest';
import { parseCandidateGroups, parseProgressionReading, parseVariations } from './client';

// The impressions of the explanations (#389): every explanation carries the
// list, and each impression its style and its source.
describe('the impressions of an explanation', () => {
  const d7 = {
    content: 'chord',
    chord: { basis: 'definition', name: 'G' },
    members: { basis: 'definition', notes: ['G', 'B', 'D'] },
    reading: {
      basis: 'school',
      kind: 'diatonic',
      function: 'dominant',
      modes: [],
      fromParallelMinor: false,
    },
    resolution: { basis: 'school', resolution: 'none' },
    cadence: { basis: 'school', cadence: 'half' },
    tensionCautions: { basis: 'school', cautions: [] },
    explanation: { mechanism: [], impression: [] },
  };
  const impression = {
    basis: 'association',
    text: 'クラシックでは、半終止は、まだ終わっていないと感じられやすい。',
    style: 'classical',
    source: { url: 'https://example.org/', title: 'A source' },
  };

  it('accepts an impression with its style and its source', () => {
    const body = {
      slots: [{ ...d7, explanation: { ...d7.explanation, impression: [impression] } }],
      stocks: [],
    };

    expect(parseProgressionReading(body)).toEqual(body);
  });

  it.each([
    { name: 'no impression', explanation: { mechanism: [] } },
    {
      name: 'an impression without style',
      explanation: { mechanism: [], impression: [{ ...impression, style: undefined }] },
    },
    {
      name: 'an impression without source',
      explanation: { mechanism: [], impression: [{ ...impression, source: undefined }] },
    },
    {
      name: 'a source without title',
      explanation: {
        mechanism: [],
        impression: [{ ...impression, source: { url: 'https://example.org/' } }],
      },
    },
  ])('rejects an explanation with $name', ({ explanation }) => {
    expect(() => parseProgressionReading({ slots: [{ ...d7, explanation }] })).toThrow(
      'slots[0].explanation',
    );
  });

  it('names the field of the source that is missing', () => {
    const explanation = { mechanism: [], impression: [{ ...impression, source: { title: 'T' } }] };

    expect(() => parseProgressionReading({ slots: [{ ...d7, explanation }] })).toThrow(
      'slots[0].explanation.impression[0].source.url',
    );
  });

  it('rejects a candidate and a variation without impression', () => {
    const labels = {
      chord: d7.chord,
      roman: { basis: 'computation', numeral: 'V' },
      members: d7.members,
      reading: d7.reading,
      explanation: { mechanism: [] },
    };
    expect(() =>
      parseCandidateGroups({ groups: [{ kind: 'diatonic', candidates: [labels] }] }),
    ).toThrow('explanation.impression');
    const variation = {
      ...labels,
      isInput: true,
      tensionCautions: d7.tensionCautions,
      outOfKey: { basis: 'computation', notes: [] },
    };
    expect(() => parseVariations({ variations: [variation] })).toThrow('explanation.impression');
  });
});
