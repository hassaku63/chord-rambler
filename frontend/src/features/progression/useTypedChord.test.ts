import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReadingAnswer, SlotReading } from '@/shared/api/client';
import { useTypedChord, withSigns } from './useTypedChord';

function readingOf(name: string): ReadingAnswer {
  const slot: SlotReading = {
    content: 'chord',
    chord: { basis: 'definition', name },
    members: { basis: 'definition', notes: [] },
    reading: {
      basis: 'school',
      kind: 'diatonic',
      function: 'subdominant',
      modes: [],
      fromParallelMinor: false,
    },
    resolution: { basis: 'computation', resolution: 'none' },
    cadence: { basis: 'school', cadence: 'none' },
    tensionCautions: { basis: 'school', cautions: [] },
    explanation: { mechanism: [], impression: [] },
  };
  return { ok: true, reading: { slots: [slot], stocks: [] } };
}

const refused: ReadingAnswer = {
  ok: false,
  problem: { title: 'Bad Request', status: 400, detail: 'slot 0: cannot read "yz" in "Cxyz"' },
};

/** Submits the name and gives what came of it. */
async function submitted(answer: () => Promise<ReadingAnswer>, typed: string) {
  const read = vi.fn(answer);
  const take = vi.fn();
  const { result } = renderHook(() => useTypedChord('C', take, read));
  let took: boolean | undefined;
  await act(async () => {
    took = await result.current.submit(typed);
  });
  return { read, take, took, note: result.current.note };
}

describe('useTypedChord', () => {
  it('reads the typed name in the key and puts in the name the engine writes', async () => {
    const { read, take, took, note } = await submitted(
      () => Promise.resolve(readingOf('Dm7(9)')),
      'Dm9',
    );

    expect(read).toHaveBeenCalledWith(
      { key: 'C', slots: [{ chord: 'Dm9', beats: 4 }] },
      expect.any(AbortSignal),
    );
    expect(take).toHaveBeenCalledWith('Dm7(9)');
    expect(took).toBe(true);
    expect(note).toEqual({ kind: 'rewritten', from: 'Dm9', to: 'Dm7(9)' });
  });

  it('says nothing when the name went in as it was typed', async () => {
    const { take, note } = await submitted(() => Promise.resolve(readingOf('Dm7')), 'Dm7');

    expect(take).toHaveBeenCalledWith('Dm7');
    expect(note).toEqual({ kind: 'none' });
  });

  it('says nothing when only the way of typing the signs differs', async () => {
    const { take, note } = await submitted(() => Promise.resolve(readingOf('F♯m/C𝄪')), 'F#m/Cx');

    expect(take).toHaveBeenCalledWith('F♯m/C𝄪');
    expect(note).toEqual({ kind: 'none' });
  });

  it('puts nothing in for a name the engine cannot read', async () => {
    const { take, took, note } = await submitted(() => Promise.resolve(refused), 'Cxyz');

    expect(take).not.toHaveBeenCalled();
    expect(took).toBe(false);
    expect(note).toEqual({ kind: 'refused', name: 'Cxyz' });
  });

  it('puts nothing in when the server cannot be reached', async () => {
    const { take, took, note } = await submitted(
      () => Promise.reject(new TypeError('offline')),
      'Dm9',
    );

    expect(take).not.toHaveBeenCalled();
    expect(took).toBe(false);
    expect(note).toEqual({ kind: 'unreachable' });
  });

  it('waits for one answer at a time, and clears what it said when the field is edited', async () => {
    let answer: (a: ReadingAnswer) => void = () => undefined;
    const read = vi.fn(() => new Promise<ReadingAnswer>((resolve) => (answer = resolve)));
    const take = vi.fn();
    const { result } = renderHook(() => useTypedChord('C', take, read));

    let first: Promise<boolean> = Promise.resolve(false);
    act(() => {
      first = result.current.submit('Cxyz');
    });
    expect(result.current.note).toEqual({ kind: 'waiting' });
    let second: boolean | undefined;
    await act(async () => {
      second = await result.current.submit('Dm');
    });
    expect(second).toBe(false);
    expect(read).toHaveBeenCalledTimes(1);

    await act(async () => {
      answer(refused);
      await first;
    });
    expect(result.current.note).toEqual({ kind: 'refused', name: 'Cxyz' });
    act(() => result.current.clear());
    expect(result.current.note).toEqual({ kind: 'none' });
  });
});

describe('useTypedChord while waiting', () => {
  /** A reader whose answer comes when the test gives it. */
  function held() {
    let give: (a: ReadingAnswer) => void = () => undefined;
    const read = vi.fn(() => new Promise<ReadingAnswer>((resolve) => (give = resolve)));
    return { read, give: (a: ReadingAnswer) => give(a) };
  }

  it('puts the answer in by the latest take, so that a change made while waiting is kept', async () => {
    const { read, give } = held();
    const before = vi.fn();
    const after = vi.fn();
    const { result, rerender } = renderHook(({ take }) => useTypedChord('C', take, read), {
      initialProps: { take: before },
    });

    let sent: Promise<boolean> = Promise.resolve(false);
    act(() => {
      sent = result.current.submit('Dm9');
    });
    rerender({ take: after });
    await act(async () => {
      give(readingOf('Dm7(9)'));
      await sent;
    });

    expect(before).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledWith('Dm7(9)');
  });

  it('says nothing of a refused name once the field was edited while waiting', async () => {
    const { read, give } = held();
    const { result } = renderHook(() => useTypedChord('C', vi.fn(), read));

    let sent: Promise<boolean> = Promise.resolve(false);
    act(() => {
      sent = result.current.submit('Cxyz');
    });
    act(() => result.current.clear());
    await act(async () => {
      give(refused);
      await sent;
    });

    expect(result.current.note).toEqual({ kind: 'none' });
  });
});

describe('withSigns', () => {
  it.each([
    ['F#m', 'F♯m'],
    ['Bbmaj7', 'B♭maj7'],
    ['Cxm', 'C𝄪m'],
    ['C##m', 'C𝄪m'],
    ['Bbbm', 'B𝄫m'],
    ['C/Bb', 'C/B♭'],
    ['Dm9', 'Dm9'],
  ])('writes %s as %s', (typed, signs) => {
    expect(withSigns(typed)).toBe(signs);
  });
});
