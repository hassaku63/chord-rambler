import { useCallback, useEffect, useRef, useState } from 'react';
import type { Note, Progression, Slot } from '@/shared/api/client';
import { getProgressionNotes } from '@/shared/api/client';
import { passagePerformance, progressionPerformance } from './schedule';
import { CHORD_BEATS } from './sketchbook';
import type { AudioContextFactory } from './usePlayer';
import { usePlayer } from './usePlayer';

export type LoopPlayback = {
  /** What plays: the sketch (once or over and over), a passage to hear chords, or nothing. */
  playing: 'sketch' | 'passage' | null;
  /** The chord sounding now, counted in the sketch, or null; a passage shows none. */
  sounding: number | null;
  /** The chord on trial while it plays, or null. */
  trying: string | null;
  loop: boolean;
  setLoop: (loop: boolean) => void;
  /** Plays the sketch from the start; with loop on, it starts again at the end. */
  play: () => void;
  /** Plays the sketch as soon as the notes of its next change come: for a sketch just made. */
  playSoon: () => void;
  stop: () => void;
  /** Stops the sound and the rounds, but not a sketch about to start (playSoon): on a change of sketch. */
  halt: () => void;
  /** Gets the sound ready in a click, before a play that waits for the server. */
  unlock: () => void;
  /** Plays the last chord and the chord after it, as if added. */
  tryAfter: (chord: string) => void;
  /** Plays the chord before, the chord in place of the one at index, and the chord after. */
  tryIn: (index: number, chord: string) => void;
  /** Plays the chord at the index of the sketch, alone. */
  playChord: (index: number) => void;
  /** Plays a progression that is not the sketch (a pattern on the start panel), once. */
  preview: (progression: Progression) => void;
};

type Passage = (of: Progression, from: number, to: number, chord: string | null) => void;

/** Trying a chord after the last, or in place of one: the chords around it sound with it. */
function trials({ key, slots }: Progression, passage: Passage) {
  return {
    tryAfter: (chord: string) => {
      const at = slots.length;
      const withChord = [...slots, { chord, beats: CHORD_BEATS }];
      passage({ key, slots: withChord }, at > 0 ? at - 1 : at, at + 1, chord);
    },
    tryIn: (index: number, chord: string) => {
      const withChord = slots.map((slot, i) => (i === index ? { chord, beats: slot.beats } : slot));
      const from = withChord[index - 1]?.chord === undefined ? index : index - 1;
      const to = withChord[index + 1]?.chord === undefined ? index + 1 : index + 2;
      passage({ key, slots: withChord }, from, to, chord);
    },
  };
}

type Latest = {
  notes: Note[] | null;
  slots: Slot[];
  tempo: number;
  loop: boolean;
  /** Whether the sketch starts again at the end of this round. */
  looping: boolean;
  /** Whether the sketch starts when its notes come. */
  soon: boolean;
};

/** Before any notes came: the latest, but its tempo. */
const NOTHING_YET: Omit<Latest, 'tempo'> = {
  notes: null,
  slots: [],
  loop: true,
  looping: false,
  soon: false,
};

/**
 * Asks for the notes of the sketch each time it changes, and hands them on
 * (null for no sketch or no answer). An answer to a sketch since changed is
 * thrown away.
 */
function useLatestNotes(
  progression: Progression | null,
  get: typeof getProgressionNotes,
  onNotes: (notes: Note[] | null, slots: Slot[]) => void,
) {
  useEffect(() => {
    if (progression === null) {
      onNotes(null, []);
      return;
    }
    const controller = new AbortController();
    get(progression, controller.signal)
      .then((answer) => {
        if (!controller.signal.aborted) {
          onNotes(answer.ok ? answer.notes : null, progression.slots);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [progression, get, onNotes]);
}

/**
 * Plays the open sketch at its tempo. The mark of the chord sounding follows
 * only the chords of the round playing (played). While the sketch plays over and over, a
 * change to it does not stop the playing: the next round plays the new notes.
 */
export function useLoopPlayback(
  progression: Progression | null,
  tempo: number,
  create?: AudioContextFactory,
  get: typeof getProgressionNotes = getProgressionNotes,
): LoopPlayback {
  const player = usePlayer(create);
  const { play: start, stop: silence, unlock } = player;
  const [loop, setLoopState] = useState(true);
  const [mode, setMode] = useState<'sketch' | 'passage'>('sketch');
  const [trying, setTrying] = useState<string | null>(null);
  const [played, setPlayed] = useState<Slot[] | null>(null);
  const latest = useRef<Latest>({ ...NOTHING_YET, tempo });
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    latest.current.tempo = tempo;
  }, [tempo]);

  const playSketch = useCallback(() => {
    const now = latest.current;
    if (now.notes === null || now.notes.length === 0) {
      now.looping = false;
      return;
    }
    start(progressionPerformance(now.notes, now.slots, now.tempo));
    setPlayed(now.slots);
    setMode('sketch');
    setTrying(null);
  }, [start]);

  useLatestNotes(
    progression,
    get,
    useCallback(
      (notes: Note[] | null, slots: Slot[]) => {
        const now = latest.current;
        now.notes = notes;
        now.slots = slots;
        if (now.soon && notes !== null) {
          now.soon = false;
          now.looping = now.loop;
          playSketch();
        }
      },
      [playSketch],
    ),
  );

  // At the end of a round, start the next one with the notes as they are now.
  useEffect(() => {
    if (!player.playing && latest.current.looping) {
      playSketch();
    }
  }, [player.playing, playSketch]);

  const halt = useCallback(() => {
    pending.current?.abort();
    latest.current.looping = false;
    silence();
  }, [silence]);

  const stop = useCallback(() => {
    latest.current.soon = false;
    halt();
  }, [halt]);

  const closed = progression === null;
  useEffect(() => {
    if (closed) {
      stop();
    }
  }, [closed, stop]);

  /**
   * Plays a passage of a progression whose notes are asked for first. While
   * the sketch plays over and over, it starts again from the top after the
   * passage, so that trying a chord does not end the rounds.
   */
  const passage = useCallback<Passage>(
    (of, from, to, chord) => {
      unlock();
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      get(of, controller.signal)
        .then((answer) => {
          if (!controller.signal.aborted && answer.ok) {
            start(passagePerformance(answer.notes, of.slots, from, to, latest.current.tempo));
            setMode('passage');
            setTrying(chord);
          }
        })
        .catch(() => undefined);
    },
    [get, start, unlock],
  );

  const slots = progression?.slots ?? [];
  const key = progression?.key ?? 'C';
  const sketchPlaying = player.playing && mode === 'sketch';

  return {
    playing: player.playing ? mode : null,
    sounding: sketchPlaying && played === slots ? player.sounding : null,
    trying: player.playing ? trying : null,
    loop,
    setLoop: (on) => {
      setLoopState(on);
      latest.current.loop = on;
      latest.current.looping = on && sketchPlaying;
    },
    play: () => {
      pending.current?.abort();
      latest.current.looping = latest.current.loop;
      playSketch();
    },
    playSoon: () => {
      unlock();
      latest.current.soon = true;
    },
    stop,
    halt,
    unlock,
    tryAfter: (chord) => trials({ key, slots }, passage).tryAfter(chord),
    tryIn: (index, chord) => trials({ key, slots }, passage).tryIn(index, chord),
    playChord: (index) => passage({ key, slots }, index, index + 1, null),
    preview: (of) => passage(of, 0, of.slots.length, null),
  };
}
