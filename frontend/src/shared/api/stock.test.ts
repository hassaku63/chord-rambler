import { describe, expect, it } from 'vitest';
import { parseProgressionReading } from './client';

// The stock progressions of a reading (#404): the run of slots, the name, whether
// it is a variant, and the source.
describe('the stock progressions of a reading', () => {
  const stock = {
    basis: 'convention',
    first: 0,
    last: 7,
    name: 'Pachelbel',
    variant: false,
    source: { url: 'https://example.org/', title: 'A source' },
  };

  it('accepts a stock progression with its run and its source', () => {
    const body = { slots: [], stocks: [stock] };

    expect(parseProgressionReading(body)).toEqual(body);
  });

  it.each([
    { name: 'no stocks', body: { slots: [] }, where: 'body.stocks' },
    {
      name: 'a stock that is not an object',
      body: { slots: [], stocks: ['x'] },
      where: 'stocks[0]',
    },
    {
      name: 'a first that is not an integer',
      body: { slots: [], stocks: [{ ...stock, first: 0.5 }] },
      where: 'stocks[0].first',
    },
    {
      name: 'a last that is missing',
      body: { slots: [], stocks: [{ ...stock, last: undefined }] },
      where: 'stocks[0].last',
    },
    {
      name: 'a variant that is not a boolean',
      body: { slots: [], stocks: [{ ...stock, variant: 'no' }] },
      where: 'stocks[0].variant',
    },
    {
      name: 'a name that is not a string',
      body: { slots: [], stocks: [{ ...stock, name: 1 }] },
      where: 'stocks[0].name',
    },
    {
      name: 'a source without a title',
      body: { slots: [], stocks: [{ ...stock, source: { url: 'https://example.org/' } }] },
      where: 'stocks[0].source.title',
    },
  ])('refuses $name', ({ body, where }) => {
    expect(() => parseProgressionReading(body)).toThrow(where);
  });
});
