/**
 * The checks the parsers of the client read an answer with: each throws
 * UnexpectedBody, naming where in the body, when a value is not of the shape
 * the contract gives it.
 */
export type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class UnexpectedBody extends Error {
  constructor(where: string) {
    super(`the server answered with an unexpected body (${where})`);
  }
}

export function fieldsAt(value: unknown, where: string): Fields {
  if (!isFields(value)) {
    throw new UnexpectedBody(where);
  }
  return value;
}

export function stringAt(fields: Fields, name: string, where: string): string {
  const value = fields[name];
  if (typeof value !== 'string') {
    throw new UnexpectedBody(`${where}.${name}`);
  }
  return value;
}

export function arrayAt(fields: Fields, name: string, where: string): unknown[] {
  const value = fields[name];
  if (!Array.isArray(value)) {
    throw new UnexpectedBody(`${where}.${name}`);
  }
  return value;
}

/** A label's fields and its basis, which every label carries. */
export function labelAt(value: unknown, where: string): { fields: Fields; basis: string } {
  const fields = fieldsAt(value, where);
  return { fields, basis: stringAt(fields, 'basis', where) };
}

/** A label whose one other field is a string: chord, roman, resolution, cadence, roleFit. */
export function oneStringLabel<N extends string>(value: unknown, name: N, where: string) {
  const { fields, basis } = labelAt(value, where);
  return { basis, [name]: stringAt(fields, name, where) } as { basis: string } & Record<N, string>;
}

export function integerAt(fields: Fields, name: string, where: string): number {
  const value = fields[name];
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new UnexpectedBody(`${where}.${name}`);
  }
  return value;
}
