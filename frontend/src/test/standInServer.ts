import { vi } from 'vitest';
import type { components, paths } from '@/shared/api/schema.gen';

/** The schemas of the contract, as generated from docs/api/openapi.yaml. */
export type Schemas = components['schemas'];

/** Every path of the contract the screen posts to. A path added to the contract joins it. */
export type Route = {
  [P in keyof paths]-?: paths[P]['post'] extends undefined ? never : P;
}[keyof paths];

type PostOf<R extends Route> = paths[R]['post'];

/** The body the contract takes on a route. */
export type RequestOf<R extends Route> =
  PostOf<R> extends { requestBody: { content: { 'application/json': infer B } } } ? B : never;

/** The body the contract gives with 200 on a route. */
export type AnswerOf<R extends Route> =
  PostOf<R> extends { responses: { 200: { content: { 'application/json': infer A } } } }
    ? A
    : never;

/** A refusal: the problem document the server answers with 400. */
export type Refusal = { refused: Schemas['Problem'] };

/** How the stand-in server answers a route: with the contract's body or a refusal. */
export type Answer<R extends Route> = (
  request: RequestOf<R>,
) => AnswerOf<R> | Refusal | Promise<AnswerOf<R> | Refusal>;

/** An answer for every route of the contract: missing one fails the type check. */
export type Answers = { [R in Route]: Answer<R> };

/** A 400 with the detail given, as the server refuses a request. */
export function refuse(detail?: string): Refusal {
  const problem: Schemas['Problem'] = { title: 'Bad Request', status: 400 };
  return { refused: detail === undefined ? problem : { ...problem, detail } };
}

/**
 * A candidate after a slot with a chord: the contract gives it the resolution
 * of that chord ("Present when the slot before holds a chord").
 */
export type AfterChord<C extends Schemas['Candidate']> = C &
  Required<Pick<Schemas['Candidate'], 'resolution'>>;

/**
 * A candidate for a slot before a slot with a chord: the contract gives it how
 * it goes on to that chord ("Present when the next slot holds a chord").
 */
export type BeforeChord = Schemas['SlotCandidate'] &
  Required<Pick<Schemas['SlotCandidate'], 'nextResolution'>>;

const API_PREFIX = '/api/v1';
const STRUCTURAL_ROLES: readonly Schemas['Role'][] = [
  'stable',
  'link',
  'prepare',
  'rise',
  'resolve',
  'close',
];

const diatonic: Schemas['ChordReadingLabel'] = {
  basis: 'school',
  kind: 'diatonic',
  function: 'subdominant',
  modes: [],
  fromParallelMinor: false,
};

/** The labels every chord the stand-in server knows has, as the server reads it alone in C. */
const alone: Pick<Schemas['ChordSlotReading'], 'resolution' | 'cadence' | 'tensionCautions'> = {
  resolution: { basis: 'school', resolution: 'none' },
  cadence: { basis: 'school', cadence: 'none' },
  tensionCautions: { basis: 'school', cautions: [] },
};

/** The sentences of the kinds the stand-in server knows, as the server makes them. */
const KIND: Record<'tonic' | 'subdominant' | 'borrowed', Schemas['Sentence']> = {
  tonic: { basis: 'school', text: 'ダイアトニックの和音で、トニックとして働き、落ち着く。' },
  subdominant: {
    basis: 'school',
    text: 'ダイアトニックの和音で、サブドミナントとして働き、動き出す。',
  },
  borrowed: { basis: 'school', text: '同主短調から借りた和音で、借用和音と呼ぶ。' },
};

/** The explanation of a chord read alone: the kind, then the notes outside the key, if any. */
function aloneExplanation(
  kind: Schemas['Sentence'],
  outside?: string,
): Schemas['ChordExplanation'] {
  return outside === undefined
    ? { mechanism: [kind], impression: [] }
    : {
        mechanism: [kind, { basis: 'computation', text: `${outside} はダイアトニックでない音。` }],
        impression: [],
      };
}

/** The members of each chord the stand-in server knows, from the root, as the contract writes them. */
const MEMBERS: Record<string, string[]> = {
  C: ['C', 'E', 'G'],
  Dm7: ['D', 'F', 'A', 'C'],
  F: ['F', 'A', 'C'],
  Fsus4: ['F', 'B♭', 'C'],
  Fm: ['F', 'A♭', 'C'],
  D7: ['D', 'F♯', 'A', 'C'],
};

/** The members label of a chord the stand-in server knows; no notes for any other. */
function membersOf(name: string): Schemas['NotesLabel'] {
  return { basis: 'definition', notes: MEMBERS[name] ?? [] };
}

/** The readings the stand-in server knows, as the contract writes them. */
const known: Record<string, Schemas['ChordSlotReading']> = {
  C: {
    content: 'chord',
    chord: { basis: 'definition', name: 'C' },
    members: membersOf('C'),
    roman: { basis: 'computation', numeral: 'I' },
    reading: { ...diatonic, function: 'tonic' },
    ...alone,
    explanation: aloneExplanation(KIND.tonic),
  },
  Dm7: {
    content: 'chord',
    chord: { basis: 'definition', name: 'Dm7' },
    members: membersOf('Dm7'),
    roman: { basis: 'computation', numeral: 'ii7' },
    reading: diatonic,
    ...alone,
    explanation: aloneExplanation(KIND.subdominant),
  },
  F: {
    content: 'chord',
    chord: { basis: 'definition', name: 'F' },
    members: membersOf('F'),
    roman: { basis: 'computation', numeral: 'IV' },
    reading: diatonic,
    ...alone,
    explanation: aloneExplanation(KIND.subdominant),
  },
  Fsus4: {
    content: 'chord',
    chord: { basis: 'definition', name: 'Fsus4' },
    members: membersOf('Fsus4'),
    roman: { basis: 'computation', numeral: 'IVsus4' },
    reading: {
      basis: 'school',
      kind: 'borrowed',
      function: 'none',
      modes: ['dorian', 'phrygian', 'mixolydian', 'aeolian', 'locrian'],
      fromParallelMinor: true,
    },
    ...alone,
    explanation: aloneExplanation(KIND.borrowed, 'B♭'),
    outOfKey: { basis: 'computation', notes: ['B♭'] },
  },
  Fm: {
    content: 'chord',
    chord: { basis: 'definition', name: 'Fm' },
    members: membersOf('Fm'),
    roman: { basis: 'computation', numeral: 'iv' },
    reading: {
      basis: 'school',
      kind: 'borrowed',
      function: 'none',
      modes: ['phrygian', 'aeolian', 'locrian'],
      fromParallelMinor: true,
    },
    ...alone,
    explanation: aloneExplanation(KIND.borrowed, 'A♭'),
    outOfKey: { basis: 'computation', notes: ['A♭'] },
  },
};

/** The interval up from the root of each chord it knows to F, as the contract writes it. */
const UP_TO_F: Record<string, string> = {
  C: 'P4',
  Dm7: 'm3',
  F: 'P1',
  Fsus4: 'P1',
  Fm: 'P1',
};

/**
 * The explanation of each candidate the stand-in server answers, as the server
 * makes it of the kind of the candidate's reading: the brief and the sentence
 * of the kind. The sentences of the labels after a chord are left out.
 */
const EXPLANATIONS: Record<string, Schemas['CandidateExplanation']> = {
  F: {
    brief: { basis: 'school', text: '動き出す（サブドミナント）' },
    mechanism: [
      { basis: 'school', text: 'ダイアトニックの和音で、サブドミナントとして働き、動き出す。' },
    ],
    impression: [],
  },
  D7: {
    brief: { basis: 'school', text: 'G へ向かうドミナント' },
    mechanism: [
      { basis: 'school', text: 'G（V）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。' },
    ],
    impression: [],
  },
  Fm: {
    brief: { basis: 'school', text: '同主短調から借りた和音' },
    mechanism: [{ basis: 'school', text: '同主短調から借りた和音で、借用和音と呼ぶ。' }],
    impression: [],
  },
};

/** The explanation of a candidate the stand-in server knows; no sentences for any other. */
function explanationOf(name: string): Schemas['CandidateExplanation'] {
  return EXPLANATIONS[name] ?? { mechanism: [], impression: [] };
}

/** The candidates after the last slot: one in each group, F with its labels after a chord. */
function candidatesAfter(progression: Schemas['Progression']): Schemas['CandidateGroups'] {
  const last = progression.slots.at(-1)?.chord;
  const after = last !== undefined;
  const candidate = (
    name: string,
    numeral: string,
    kind: Schemas['ChordReadingLabel']['kind'],
    branch?: Schemas['BranchLabel'],
  ): Schemas['Candidate'] => ({
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral },
    members: membersOf(name),
    reading: { ...diatonic, kind, function: 'none' },
    explanation: explanationOf(name),
    ...(after && { resolution: { basis: 'school', resolution: 'none' } }),
    ...(branch && { branch }),
  });
  const f: Schemas['Candidate'] = {
    ...candidate('F', 'IV', 'diatonic', { basis: 'school', index: 1, seat: 'subdominant' }),
    reading: diatonic,
  };
  if (after) {
    const interval = UP_TO_F[last];
    if (interval !== undefined) {
      f.rootMotion = { basis: 'computation', interval };
    }
    f.commonTones = { basis: 'computation', count: 2 };
    f.preference = {
      basis: 'convention',
      from: 'subdominant',
      to: 'subdominant',
      preference: 'less-common',
      style: 'classical',
    };
  }
  return {
    groups: [
      { kind: 'diatonic', candidates: [f] },
      {
        kind: 'secondary-dominant',
        candidates: [
          candidate('D7', 'V7/V', 'secondary-dominant', {
            basis: 'school',
            index: 2,
            seat: 'secondary-dominant',
          }),
        ],
      },
      {
        kind: 'borrowed',
        candidates: [
          candidate('Fm', 'iv', 'borrowed', { basis: 'school', index: 3, seat: 'borrowed' }),
        ],
      },
    ],
  };
}

/**
 * The candidates for a slot: those after the slot before, with how they go on
 * to a chord in the next slot and, for a structural role, a role fit.
 */
function candidatesFor({
  progression,
  slot,
}: Schemas['SlotCandidatesRequest']): Schemas['SlotCandidateGroups'] {
  const next = progression.slots[slot + 1]?.chord !== undefined;
  const role = progression.slots[slot]?.role;
  const structural = role !== undefined && STRUCTURAL_ROLES.includes(role);
  const before = { ...progression, slots: progression.slots.slice(0, slot) };
  return {
    groups: candidatesAfter(before).groups.map(({ kind, candidates }) => ({
      kind,
      candidates: candidates.map((c) => {
        // The stand-in keeps the next-candidates marks of the slots before this
        // one. The engine's C2 choice for a structural role is not copied here.
        const withoutBranch: Schemas['SlotCandidate'] = { ...c };
        delete withoutBranch.branch;
        return {
          ...withoutBranch,
          ...(next && { nextResolution: { basis: 'school', resolution: 'none' } }),
          ...(structural && { roleFit: { basis: 'school', fit: 'undecided', unmet: [] } }),
        };
      }),
    })),
  };
}

/**
 * The variations of F, F and Fsus4, with the labels of their readings in C
 * (Fsus4 has B♭ outside the key); a 400 for any other chord, as for a chord
 * with no third.
 */
function variationsOf({ chord }: Schemas['VariationsRequest']): Schemas['Variations'] | Refusal {
  if (chord !== 'F') {
    return refuse('the chord has no third');
  }
  // Each variation carries the labels of the chord as the readings know it.
  const variations = ['F', 'Fsus4'].flatMap((name): Schemas['Variation'][] => {
    const slot = known[name];
    return slot === undefined
      ? []
      : [
          {
            chord: slot.chord,
            isInput: name === chord,
            members: slot.members,
            reading: slot.reading,
            tensionCautions: slot.tensionCautions,
            outOfKey: slot.outOfKey ?? { basis: 'computation', notes: [] },
            explanation: slot.explanation,
          },
        ];
  });
  return { variations };
}

/** One note of middle C for each slot with a chord. */
function notesOf(progression: Schemas['Progression']): Schemas['ProgressionNotes'] {
  let start = 0;
  const notes: Schemas['Note'][] = [];
  for (const slot of progression.slots) {
    if (slot.chord !== undefined) {
      notes.push({ pitch: 60, start, beats: slot.beats, velocity: 64 });
    }
    start += slot.beats;
  }
  return { notes };
}

/** The beats of a phrase, as the server cuts them (docs/api/openapi.yaml). */
const PHRASE_BEATS = 16;

/**
 * The readings of the chords it knows; a 400 naming the first slot that
 * crosses into the next phrase, as the server refuses it, or the first chord
 * it cannot read.
 */
function readingsOf(progression: Schemas['Progression']): Schemas['ProgressionReading'] | Refusal {
  const slots: Schemas['SlotReading'][] = [];
  let start = 0;
  for (const [i, slot] of progression.slots.entries()) {
    if ((start % PHRASE_BEATS) + slot.beats > PHRASE_BEATS) {
      const { refused } = refuse(`slot ${i}: a slot must not cross the boundary of a phrase`);
      return { refused: { ...refused, slot: i } };
    }
    start += slot.beats;
    const reading: Schemas['SlotReading'] | undefined =
      slot.chord === undefined ? { content: slot.content ?? 'unchosen' } : known[slot.chord];
    if (reading === undefined) {
      return refuse(`slot ${i}: cannot read the chord name "${slot.chord ?? ''}"`);
    }
    slots.push(reading);
  }
  return { slots, stocks: [] };
}

/** How the stand-in server answers each route unless a test says otherwise. */
export const world: Answers = {
  '/progressions/readings': readingsOf,
  '/progressions/notes': notesOf,
  '/progressions/next-candidates': ({ progression }) => candidatesAfter(progression),
  '/progressions/slot-candidates': candidatesFor,
  '/variations': variationsOf,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/**
 * A fetch that answers every route of the contract like the server: as the
 * world does, or as the answers given. A path outside the contract throws.
 */
export function standInServer(answers: Partial<Answers> = {}) {
  const routes: Answers = { ...world, ...answers };
  return async (url: string, init?: RequestInit): Promise<Response> => {
    const route = url.slice(API_PREFIX.length);
    if (!url.startsWith(API_PREFIX) || !(route in routes)) {
      throw new Error(`the stand-in server does not know ${url}`);
    }
    const answer = routes[route as Route] as (request: unknown) => ReturnType<Answer<Route>>;
    const reply = await answer(JSON.parse(init?.body as string));
    return 'refused' in reply ? json(reply.refused, reply.refused.status) : json(reply);
  };
}

/** Puts the stand-in server in place of fetch; vi.unstubAllGlobals takes it away. */
export function stubServer(answers: Partial<Answers> = {}) {
  vi.stubGlobal('fetch', vi.fn(standInServer(answers)));
}
