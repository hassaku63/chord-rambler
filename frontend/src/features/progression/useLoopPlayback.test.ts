import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Note, Progression } from '@/shared/api/client';
import { fakeAudio } from '@/test/fakeAudioContext';
import { useLoopPlayback } from './useLoopPlayback';

// At 240 bpm a beat is 0.25 s, so a 4-beat chord sounds for 1 s.
const TEMPO = 240;
const sketch: Progression = {
  key: 'C',
  slots: [
    { chord: 'C', beats: 4 },
    { chord: 'G', beats: 4 },
  ],
};

/** One note on each chord of whatever progression is asked about. */
function notesOf(progression: Progression): Note[] {
  return progression.slots.map((_, i) => ({ pitch: 60, start: i * 4, beats: 4, velocity: 80 }));
}

const get = vi.fn((progression: Progression) =>
  Promise.resolve({ ok: true as const, notes: notesOf(progression) }),
);

/** Lets the answers to the notes come. */
async function answered() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('useLoopPlayback', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays the sketch over and over, and starts the rounds again after a chord is tried', async () => {
    const audio = fakeAudio();
    const { result } = renderHook(() => useLoopPlayback(sketch, TEMPO, audio.create, get));
    await answered();

    act(() => result.current.play());
    expect(result.current.playing).toBe('sketch');

    act(() => result.current.tryAfter('Am'));
    await answered();
    expect(result.current.playing).toBe('passage');
    expect(result.current.trying).toBe('Am');

    // The passage (G then Am) takes 2 s; then the sketch plays again from the top.
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(result.current.playing).toBe('sketch');
  });

  it('plays a tried chord once when the sketch is not playing', async () => {
    const audio = fakeAudio();
    const { result } = renderHook(() => useLoopPlayback(sketch, TEMPO, audio.create, get));
    await answered();

    act(() => result.current.tryAfter('Am'));
    await answered();
    expect(result.current.playing).toBe('passage');

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(result.current.playing).toBeNull();
  });
});
