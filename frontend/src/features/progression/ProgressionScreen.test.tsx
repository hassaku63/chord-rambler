import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAudio } from '@/test/fakeAudioContext';
import { stubServer, world } from '@/test/standInServer';
import { marksLine } from '@/test/marks';
import { ProgressionScreen } from './ProgressionScreen';

function addChord(name: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'コード名' }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'コードを足す' }));
}

describe('ProgressionScreen', () => {
  beforeEach(() => stubServer());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('starts from 始まり: the panel says so and the strip says it has no slots yet', () => {
    render(<ProgressionScreen />);

    expect(
      within(screen.getByRole('complementary')).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('始まり');
    expect(screen.getByText('コードはまだありません。')).toBeInTheDocument();
    addChord('C');
    expect(screen.queryByText('コードはまだありません。')).not.toBeInTheDocument();
  });

  it('shows the chord name and the Roman numeral on the card of an added chord', async () => {
    render(<ProgressionScreen />);

    addChord('Dm7');

    const strip = screen.getByRole('list', { name: '進行' });
    const card = within(strip).getByRole('listitem');
    expect(await within(card).findByText('ii7')).toBeInTheDocument();
    expect(within(card).getByText('Dm7')).toBeInTheDocument();
    expect(within(card).getByText(marksLine('ダイアトニック S'))).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the detail of the problem and marks the slot it names', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');

    addChord('Hm');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'slot 1: cannot read the chord name "Hm"',
    );
    const cards = within(screen.getByRole('list', { name: '進行' })).getAllByRole('listitem');
    expect(
      cards.map((card) => within(card).queryByText('このコードを読めません') !== null),
    ).toEqual([false, true]);
  });

  it('shows the labels of the chosen slot, its members first, with the kind of knowledge each rests on', async () => {
    render(<ProgressionScreen />);
    addChord('Fm');
    await within(screen.getByRole('list', { name: '進行' })).findByText('iv');

    fireEvent.click(screen.getByRole('button', { name: 'Fm iv 借用和音' }));

    const detail = screen.getByRole('region', { name: 'Fm（iv） の解説' });
    const text = (el: HTMLElement) => el.textContent;
    expect(within(detail).getAllByRole('term').map(text)).toEqual([
      '構成音',
      '種別',
      '借用元',
      'ダイアトニックでない音',
    ]);
    expect(within(detail).getAllByRole('definition').map(text)).toEqual([
      'F A♭ C 〔定義〕',
      '借用和音 〔流儀〕',
      '同主短調 〔流儀〕',
      'A♭ 〔計算〕',
    ]);
  });

  it('adds empty slots, changes a length and removes a slot', () => {
    render(<ProgressionScreen />);
    fireEvent.click(screen.getByRole('button', { name: 'N.C. を足す' }));
    fireEvent.click(screen.getByRole('button', { name: 'まだ選んでいないコードを足す' }));

    const [firstLength] = screen.getAllByRole('combobox', { name: '長さ' });
    fireEvent.change(firstLength ?? document.body, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'まだ選んでいない を消す' }));

    const [card, ...rest] = within(screen.getByRole('list', { name: '進行' })).getAllByRole(
      'listitem',
    );
    expect(rest).toEqual([]);
    expect(card).toHaveTextContent('N.C.');
    expect(screen.getByRole('combobox', { name: '長さ' })).toHaveValue('2');
  });

  it('sends the key chosen with the progression', () => {
    render(<ProgressionScreen />);

    fireEvent.change(screen.getByRole('combobox', { name: 'キー' }), { target: { value: 'B♭' } });

    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/progressions/readings',
      expect.objectContaining({ body: JSON.stringify({ key: 'B♭', slots: [] }) }),
    );
  });

  it('plays the progression, marks the slot sounding, and stops when pressed again', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    const play = screen.getByRole('button', { name: '進行を鳴らす' });
    expect(play).toBeDisabled();
    addChord('Dm7');
    await waitFor(() => expect(play).toBeEnabled());

    fireEvent.click(play);

    expect(play).toHaveAttribute('aria-pressed', 'true');
    expect(audio.context.oscillators).toHaveLength(1);
    const card = within(screen.getByRole('list', { name: '進行' })).getByRole('listitem');
    expect(await within(card).findByText('鳴っています')).toBeInTheDocument();
    expect(card).toHaveAttribute('aria-current', 'true');
    const node = within(screen.getByRole('list', { name: '本線' })).getByRole('listitem');
    expect(node).toHaveAttribute('aria-current', 'true');
    expect(node).toHaveTextContent('鳴っています');

    fireEvent.click(play);

    expect(play).toHaveAttribute('aria-pressed', 'false');
    expect(within(card).queryByText('鳴っています')).not.toBeInTheDocument();
    expect(node).not.toHaveAttribute('aria-current');
    expect(audio.context.oscillators[0]?.cut).toBe(true);
  });

  it('plays the chosen slot alone, and stops', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('Dm7');
    addChord('Fm');
    const playSlot = screen.getByRole('button', { name: 'このコードだけ鳴らす' });
    const stop = screen.getByRole('button', { name: '止める' });
    await within(screen.getByRole('list', { name: '進行' })).findByText('iv');
    expect(playSlot).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Fm iv 借用和音' }));
    await waitFor(() => expect(playSlot).toBeEnabled());
    fireEvent.click(playSlot);

    expect(playSlot).toHaveAttribute('aria-pressed', 'true');
    expect(audio.context.oscillators.map((o) => o.startedAt)).toEqual([1.05]);
    fireEvent.click(stop);
    expect(playSlot).toHaveAttribute('aria-pressed', 'false');
    expect(stop).toBeDisabled();
  });

  it('shows the candidates by group, only the diatonic group open, with their labels and sentences', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');

    const diatonic = await screen.findByRole('list', { name: 'ダイアトニックの候補' });
    const f = within(diatonic).getByRole('listitem');
    await waitFor(() =>
      expect(f).toHaveTextContent('S 根音の動き 短 3 度上 共通音 2 クラシックでは、より少ない'),
    );
    expect(within(f).getByText('F')).toBeInTheDocument();
    expect(within(f).getByText('IV')).toBeInTheDocument();
    // A closed details element hides all but its summary.
    expect(diatonic).toBeVisible();
    for (const name of ['セカンダリー・ドミナントの候補', '借用和音の候補']) {
      expect(screen.getByRole('list', { name, hidden: true })).not.toBeVisible();
    }
    const text = (el: HTMLElement) => el.textContent;
    expect(within(f).getAllByRole('term').map(text)).toEqual([
      '構成音',
      '種別',
      '機能',
      '根音の動き',
      '共通音',
      'よく使われるか',
    ]);
    const definitions = within(f).getAllByRole('definition').map(text);
    expect(definitions[0]).toBe('F A C 〔定義〕');
    expect(definitions.at(-1)).toBe(
      'サブドミナント → サブドミナント、クラシックでは、より少ない 〔慣習〕',
    );
    // The detail (詳しい解説) holds the sentences of its mechanism, as the server writes them.
    const sentence = within(f).getByText(
      'ダイアトニックの和音で、サブドミナントとして働き、動き出す。',
    );
    expect(sentence).toHaveTextContent(/ 〔流儀〕$/);
    expect(within(f).getByRole('group', { hidden: true })).toContainElement(sentence);
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/progressions/next-candidates',
      expect.objectContaining({
        body: JSON.stringify({
          progression: { key: 'C', slots: [{ chord: 'Dm7', beats: 4 }] },
          beats: 4,
        }),
      }),
    );
  });

  it('names the root motion of a candidate in words: F after C goes up a perfect fourth', async () => {
    render(<ProgressionScreen />);
    addChord('C');

    const diatonic = await screen.findByRole('list', { name: 'ダイアトニックの候補' });
    const f = within(diatonic).getByRole('listitem');
    await waitFor(() => expect(f).toHaveTextContent('根音の動き 完全 4 度上'));
    expect(f).not.toHaveTextContent('P4');
    const terms = within(f).getAllByRole('term');
    const definitions = within(f).getAllByRole('definition');
    const motion = terms.findIndex((term) => term.textContent === '根音の動き');
    expect(definitions[motion]).toHaveTextContent('完全 4 度上 〔計算〕');
  });

  it('adds a candidate after the last slot', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');

    fireEvent.click(await screen.findByRole('button', { name: 'F を足す' }));

    const cards = within(screen.getByRole('list', { name: '進行' })).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(await within(cards[1] ?? document.body).findByText('IV')).toBeInTheDocument();
  });

  it('keeps the list, the open groups and the focus while the next candidates come', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    stubServer({
      '/progressions/next-candidates': async (request) => {
        if (request.progression.slots.some((slot) => slot.chord === 'F')) {
          await held;
        }
        return world['/progressions/next-candidates'](request);
      },
    });
    render(<ProgressionScreen />);
    addChord('Dm7');
    const add = await screen.findByRole('button', { name: 'F を足す' });
    fireEvent.click(screen.getByText('借用和音（1）'));
    await waitFor(() => expect(screen.getByRole('list', { name: '借用和音の候補' })).toBeVisible());

    add.focus();
    fireEvent.click(add);

    const region = screen.getByRole('region', { name: /^他の候補/ });
    expect(screen.getByRole('heading', { name: /^他の候補/ })).toHaveFocus();
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(within(region).getByText('新しい候補を待っています。')).toBeInTheDocument();
    expect(within(region).getByRole('list', { name: '借用和音の候補' })).toBeVisible();

    await act(async () => {
      release();
      await held;
    });

    await waitFor(() => expect(region).toHaveAttribute('aria-busy', 'false'));
    expect(within(region).queryByText('新しい候補を待っています。')).not.toBeInTheDocument();
    expect(within(region).getByRole('list', { name: '借用和音の候補' })).toBeVisible();
    expect(within(region).getByRole('list', { name: 'ダイアトニックの候補' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /^他の候補/ })).toHaveFocus();
  });

  it('cuts a typed chord to the beats left in the phrase', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');
    fireEvent.change(screen.getByRole('combobox', { name: '長さ' }), { target: { value: '15' } });

    addChord('F');

    const cards = within(screen.getByRole('list', { name: '進行' })).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[1] ?? document.body).getByRole('combobox', { name: '長さ' })).toHaveValue(
      '1',
    );
    await screen.findByRole('heading', { name: '他の候補（末尾に足す、4 拍）' });
  });

  it('puts a variation in place of the chosen chord, keeping its length and the list', async () => {
    render(<ProgressionScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'F を足す' }));
    fireEvent.change(screen.getByRole('combobox', { name: '長さ' }), { target: { value: '2' } });
    // In the strip: the branches have an F of their own.
    const strip = screen.getByRole('list', { name: '進行' });
    fireEvent.click(await within(strip).findByRole('button', { name: /^F IV/ }));
    const list = await screen.findByRole('list', { name: 'F のコードタイプを変える' });
    expect(within(list).getByRole('button', { name: 'F' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(within(list).getByRole('button', { name: 'Fsus4' }));

    const card = within(screen.getByRole('list', { name: '進行' })).getByRole('listitem');
    expect(await within(card).findByText('Fsus4')).toBeInTheDocument();
    expect(within(card).getByRole('combobox', { name: '長さ' })).toHaveValue('2');
    // The list still comes from F, the chord the slot was added with.
    const again = await screen.findByRole('list', { name: 'F のコードタイプを変える' });
    expect(within(again).getByRole('button', { name: 'Fsus4' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('names the notes outside the key beside a variation that has any, not in its button', async () => {
    render(<ProgressionScreen />);
    addChord('F');
    // In the strip: the branches have an F of their own.
    const strip = screen.getByRole('list', { name: '進行' });
    fireEvent.click(await within(strip).findByRole('button', { name: /^F IV/ }));

    const list = await screen.findByRole('list', { name: 'F のコードタイプを変える' });
    const text = (el: HTMLElement) => el.textContent;
    expect(within(list).getAllByRole('listitem').map(text)).toEqual([
      'F ダイアトニック S',
      'Fsus4 借用和音 ダイアトニックでない音 B♭',
    ]);
    expect(within(list).getAllByRole('button').map(text)).toEqual(['F', 'Fsus4']);
  });

  it('shows no variations for a chord with no third typed in', async () => {
    render(<ProgressionScreen />);
    addChord('Fsus4');

    // The card's name grows with its reading's labels once the reading comes.
    fireEvent.click(await screen.findByRole('button', { name: /^Fsus4(?! を消す)/ }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/v1/variations',
        expect.objectContaining({ body: JSON.stringify({ key: 'C', chord: 'Fsus4' }) }),
      ),
    );
    // Let the refusal come in.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole('list', { name: /のコードタイプを変える/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('plays the last chord and then a candidate on trial', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('Dm7');
    const trial = await screen.findByRole('button', { name: 'F を聴く' });

    fireEvent.click(trial);

    await waitFor(() => expect(trial).toHaveAttribute('aria-pressed', 'true'));
    // Dm7 from the start, F 4 beats later at 90 BPM.
    const starts = audio.context.oscillators.map((o) => o.startedAt);
    expect(starts).toEqual([1.05, expect.closeTo(3.717)]);
    const f = within(screen.getByRole('list', { name: 'ダイアトニックの候補' })).getByRole(
      'listitem',
    );
    expect(within(f).getByText('聴いている')).toBeInTheDocument();
    expect(f).toHaveAttribute('aria-current', 'true');

    fireEvent.click(trial);

    expect(trial).toHaveAttribute('aria-pressed', 'false');
    expect(within(f).queryByText('聴いている')).not.toBeInTheDocument();
    expect(f).not.toHaveAttribute('aria-current');
  });

  it('starts at 90 BPM and takes another tempo', () => {
    render(<ProgressionScreen />);
    const tempo = screen.getByRole('slider', { name: /テンポ/ });
    expect(tempo).toHaveValue('90');

    fireEvent.change(tempo, { target: { value: '120' } });

    expect(tempo).toHaveValue('120');
    expect(tempo).toHaveAttribute('aria-valuetext', '120 BPM');
  });
});
