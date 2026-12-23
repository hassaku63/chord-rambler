import { describe, expect, it } from 'vitest';
import { isLetterKey } from './keys';

describe('isLetterKey', () => {
  it.each([
    { key: 'c', code: 'KeyC', want: true },
    { key: 'C', code: 'KeyC', want: true },
    { key: 'с', code: 'KeyC', want: true }, // Cyrillic es, on the key of C
    { key: 'j', code: 'KeyC', want: false }, // Dvorak types j on the key of C
    { key: 'c', code: 'KeyI', want: true }, // Dvorak types c on the key of I
    { key: 'я', code: 'KeyZ', want: false },
    { key: 'v', code: 'KeyV', want: false },
  ])('$key on $code is C: $want', ({ key, code, want }) => {
    expect(isLetterKey({ key, code }, 'c')).toBe(want);
  });

  it('reads a non-Latin character on the key of Z as Z', () => {
    expect(isLetterKey({ key: 'я', code: 'KeyZ' }, 'z')).toBe(true);
  });
});
