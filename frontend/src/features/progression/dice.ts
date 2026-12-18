import type { Candidate, Progression } from '@/shared/api/client';
import { getNextCandidates, readProgression } from '@/shared/api/client';
import { CHORD_BEATS } from './sketchbook';
import { KEY_TRIADS } from './words';

export type DiceApi = {
  next: typeof getNextCandidates;
  read: typeof readProgression;
  random: () => number;
};

const DEFAULT_API: DiceApi = {
  next: getNextCandidates,
  read: readProgression,
  random: Math.random,
};

function pick<T>(items: T[], random: () => number): T | undefined {
  return items[Math.floor(random() * items.length)];
}

function withChord(progression: Progression, chord: string): Progression {
  return { ...progression, slots: [...progression.slots, { chord, beats: CHORD_BEATS }] };
}

async function candidatesAfter(progression: Progression, api: DiceApi): Promise<Candidate[]> {
  try {
    const answer = await api.next(progression, CHORD_BEATS);
    return answer.ok ? answer.groups.flatMap((g) => g.candidates) : [];
  } catch {
    // No answer (the server cannot be reached): nothing to draw from.
    return [];
  }
}

/**
 * Four chords made by following the engine, adding no theory of the screen's
 * own: the first is I; the second and third are drawn from the branches the
 * engine marks in the key (one of each function it chose); the fourth is drawn
 * from the seven chords of the key that the engine reads as ending on a
 * cadence there, or from the branches when none does. Null when the server
 * cannot be asked.
 */
export async function roll(key: string, api: DiceApi = DEFAULT_API): Promise<string[] | null> {
  let progression: Progression = { key, slots: [] };
  const first = (await candidatesAfter(progression, api)).find((c) => c.roman.numeral === 'I');
  if (first === undefined) {
    return null;
  }
  progression = withChord(progression, first.chord.name);
  for (let i = 0; i < 2; i += 1) {
    const branches = (await candidatesAfter(progression, api)).filter(
      (c) => c.branch !== undefined && c.reading.kind === 'diatonic',
    );
    const chosen = pick(branches, api.random);
    if (chosen === undefined) {
      return null;
    }
    progression = withChord(progression, chosen.chord.name);
  }
  const candidates = await candidatesAfter(progression, api);
  const triads = candidates.filter(
    (c) => c.reading.kind === 'diatonic' && KEY_TRIADS.some((n) => n === c.roman.numeral),
  );
  const ending = await Promise.all(
    triads.map(async (c) => {
      const answer = await api.read(withChord(progression, c.chord.name)).catch(() => null);
      const last = answer?.ok ? answer.reading.slots.at(-1) : undefined;
      return last?.content === 'chord' && last.cadence.cadence !== 'none' ? c : null;
    }),
  );
  const endings = ending.filter((c): c is Candidate => c !== null);
  const last = pick(
    endings.length > 0 ? endings : candidates.filter((c) => c.branch !== undefined),
    api.random,
  );
  return last === undefined
    ? null
    : [...progression.slots.map((s) => s.chord ?? ''), last.chord.name];
}
