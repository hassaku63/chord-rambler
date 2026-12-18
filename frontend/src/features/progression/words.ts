import type { components } from '@/shared/api/schema.gen';

type Fn = components['schemas']['ChordReadingLabel']['function'];

/**
 * The work of each function in the words of its definition in
 * docs/glossary.md, shortened (トニックへ向かう緊張を作る → 緊張を作る), for
 * the chord's tile of the sketch screen. The screen writes no sentence of its
 * own; these are the glossary's words for the work, with the function's name.
 */
export const FUNCTION_WORK: Record<Fn, string | null> = {
  none: null,
  tonic: '落ち着く',
  subdominant: '動き出す',
  dominant: '緊張を作る',
};

/** The seven chords of the key, in the order of the scale: the palette's fixed places. */
export const KEY_TRIADS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] as const;

/** The groups of candidates whose chords are outside the key, as the contract names them. */
export const OUTSIDE_KINDS = ['secondary-dominant', 'borrowed'] as const;
