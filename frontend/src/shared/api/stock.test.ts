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
    { name: 'no basis', stock: { ...stock, basis: undefined }, where: 'stocks[0].basis' },
    {
      name: 'a first that is not an integer',
      stock: { ...stock, first: 0.5 },
      where: 'stocks[0].first',
    },
    {
      name: 'a first before the first slot',
      stock: { ...stock, first: -1 },
      where: 'stocks[0].first',
    },
    {
      name: 'a last that is missing',
      stock: { ...stock, last: undefined },
      where: 'stocks[0].last',
    },
    {
      name: 'a last before the first',
      stock: { ...stock, first: 4, last: 3 },
      where: 'stocks[0].last',
    },
    {
      name: 'a variant that is not a boolean',
      stock: { ...stock, variant: 'no' },
      where: 'stocks[0].variant',
    },
    { name: 'a name that is not a string', stock: { ...stock, name: 1 }, where: 'stocks[0].name' },
    {
      name: 'a source that is not an object',
      stock: { ...stock, source: 'x' },
      where: 'stocks[0].source',
    },
    {
      name: 'a source without a url',
      stock: { ...stock, source: { title: 'T' } },
      where: 'stocks[0].source.url',
    },
    {
      name: 'a source without a title',
      stock: { ...stock, source: { url: 'https://example.org/' } },
      where: 'stocks[0].source.title',
    },
  ])('refuses $name', ({ body, stock: s, where }) => {
    // The whole place is matched, so that a mistake deeper in the stock does not pass.
    expect(() => parseProgressionReading(body ?? { slots: [], stocks: [s] })).toThrow(`(${where})`);
  });
});
