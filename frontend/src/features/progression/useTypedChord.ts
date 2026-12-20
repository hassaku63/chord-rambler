import { useEffect, useRef, useState } from 'react';
import { readProgression } from '@/shared/api/client';
import { CHORD_BEATS } from './sketchbook';

/** What the field for a typed chord name says under it (#357). */
export type TypedNote =
  | { kind: 'none' }
  | { kind: 'waiting' }
  | { kind: 'rewritten'; from: string; to: string }
  | { kind: 'refused'; name: string }
  | { kind: 'unreachable' };

/** The ways of typing an accidental that the engine reads and writes as one sign. */
const SIGNS: readonly (readonly [string, string])[] = [
  ['♯♯', '𝄪'],
  ['##', '𝄪'],
  ['x', '𝄪'],
  ['♭♭', '𝄫'],
  ['bb', '𝄫'],
  ['#', '♯'],
  ['b', '♭'],
];

/**
 * The name with its accidentals written as the engine writes them. No kind of
 * chord has a b or an x in its letters (theory-conventions.md, 6), so each is a
 * sign here; a typed name that differs from the engine's only by these is not
 * rewritten for the eye.
 */
export function withSigns(name: string): string {
  return SIGNS.reduce((s, [typed, sign]) => s.replaceAll(typed, sign), name);
}

/**
 * Reads a typed chord name in the key before it goes into the sketch: the
 * engine's name goes in, so that a chord has one name on every tile; a name
 * the engine cannot read does not go in (#357). submit resolves with whether
 * the chord went in, so that the field keeps what was typed otherwise.
 *
 * The answer goes in by the take of the latest render, not of the one that
 * sent it: a chord added or a tile chosen while waiting is kept, and the chord
 * goes where the palette says it goes when it comes. Once the field is edited
 * while waiting, the answer says nothing about a name no longer there.
 */
export function useTypedChord(
  key: string,
  take: (name: string) => void,
  read: typeof readProgression = readProgression,
): { note: TypedNote; submit: (typed: string) => Promise<boolean>; clear: () => void } {
  const [note, setNote] = useState<TypedNote>({ kind: 'none' });
  const asking = useRef<AbortController | null>(null);
  const edited = useRef(false);
  // Read through a call: the field may be edited while the answer is awaited.
  const wasEdited = () => edited.current;
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => () => asking.current?.abort(), []);

  const submit = async (typed: string): Promise<boolean> => {
    if (asking.current !== null) {
      return false;
    }
    const controller = new AbortController();
    asking.current = controller;
    edited.current = false;
    setNote({ kind: 'waiting' });
    try {
      const answer = await read(
        { key, slots: [{ chord: typed, beats: CHORD_BEATS }] },
        controller.signal,
      );
      if (controller.signal.aborted) {
        return false;
      }
      const slot = answer.ok ? answer.reading.slots[0] : undefined;
      if (slot?.content !== 'chord') {
        setNote(wasEdited() ? { kind: 'none' } : { kind: 'refused', name: typed });
        return false;
      }
      const name = slot.chord.name;
      latest.current(name);
      setNote(
        withSigns(typed) === name ? { kind: 'none' } : { kind: 'rewritten', from: typed, to: name },
      );
      return true;
    } catch {
      if (!controller.signal.aborted) {
        setNote(wasEdited() ? { kind: 'none' } : { kind: 'unreachable' });
      }
      return false;
    } finally {
      asking.current = null;
    }
  };
  const clear = () => {
    edited.current = true;
    setNote((n) => (n.kind === 'waiting' ? n : { kind: 'none' }));
  };
  return { note, submit, clear };
}
