import type { components } from './schema.gen';
import { fieldsAt, integerAt, labelAt, stringAt, UnexpectedBody } from './fields';

/** A stock progression found in a progression: the run of slots, its name and its source. */
export type StockLabel = Omit<components['schemas']['StockLabel'], 'basis'> & { basis: string };

/** Turns an unknown value into a stock progression of a reading, or throws. */
export function parseStock(value: unknown, where: string): StockLabel {
  const { fields, basis } = labelAt(value, where);
  const variant = fields.variant;
  if (typeof variant !== 'boolean') {
    throw new UnexpectedBody(`${where}.variant`);
  }
  const first = integerAt(fields, 'first', where);
  const last = integerAt(fields, 'last', where);
  // The indexes say where a run is drawn: never before the first slot, and the
  // last never before the first.
  if (first < 0) {
    throw new UnexpectedBody(`${where}.first`);
  }
  if (last < first) {
    throw new UnexpectedBody(`${where}.last`);
  }
  const source = fieldsAt(fields.source, `${where}.source`);
  return {
    basis,
    first,
    last,
    name: stringAt(fields, 'name', where),
    variant,
    source: {
      url: stringAt(source, 'url', `${where}.source`),
      title: stringAt(source, 'title', `${where}.source`),
    },
  };
}
