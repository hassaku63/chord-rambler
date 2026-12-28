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
  const source = fieldsAt(fields.source, `${where}.source`);
  return {
    basis,
    first: integerAt(fields, 'first', where),
    last: integerAt(fields, 'last', where),
    name: stringAt(fields, 'name', where),
    variant,
    source: {
      url: stringAt(source, 'url', `${where}.source`),
      title: stringAt(source, 'title', `${where}.source`),
    },
  };
}
