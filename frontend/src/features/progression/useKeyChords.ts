import { useEffect, useState } from 'react';
import type { Candidate } from '@/shared/api/client';
import { getNextCandidates } from '@/shared/api/client';
import { CHORD_BEATS } from './sketchbook';

/**
 * The chords of the key by their Roman numerals, from the candidates for the
 * first chord of an empty progression: the server spells them, the screen
 * does not. Null until they come or when the server cannot be reached.
 */
export function useKeyChords(
  key: string,
  get: typeof getNextCandidates = getNextCandidates,
): { names: Map<string, string>; candidates: Candidate[] } | null {
  const [answer, setAnswer] = useState<{
    key: string;
    names: Map<string, string>;
    candidates: Candidate[];
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    get({ key, slots: [] }, CHORD_BEATS, controller.signal)
      .then((a) => {
        if (!controller.signal.aborted && a.ok) {
          const candidates = a.groups.flatMap((g) => g.candidates);
          setAnswer({
            key,
            candidates,
            names: new Map(candidates.map((c) => [c.roman.numeral, c.chord.name])),
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [key, get]);
  return answer?.key === key ? answer : null;
}
