import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAudio } from '@/test/fakeAudioContext';
import type { Schemas } from '@/test/standInServer';
import { stubServer, world } from '@/test/standInServer';
import { ProgressionScreen } from './ProgressionScreen';

function addChord(name: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'コード名' }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'コードを足す' }));
}

const branches = () => screen.getByRole('toolbar', { name: '枝' });
const footprint = () => screen.getByRole('toolbar', { name: '探索の足跡' });
const strip = () => screen.getByRole('list', { name: '進行' });
const panel = () => screen.getByRole('complementary');
const text = (el: HTMLElement) => el.textContent;
/** The chords in the strip, slot by slot. */
const chords = () =>
  within(strip())
    .getAllByRole('listitem')
    .map((card) => within(card).getAllByText(/^(F|Fm|Dm7)$/)[0]?.textContent);

/** The branch of the chord in the group, once the answer to the latest progression is in. */
async function branch(chord: string, group = branches) {
  await waitFor(() => expect(group()).toHaveAttribute('aria-busy', 'false'));
  return within(group()).getByRole('button', { name: new RegExp(`^${chord} `) });
}

describe('ProgressionScreen with branches in the explore tab', () => {
  beforeEach(() => stubServer());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('grows the first candidates as branches from a start point, with chord, numeral and brief', async () => {
    render(<ProgressionScreen />);

    expect(
      await within(screen.getByRole('region', { name: '流れ' })).findByText('始まり'),
    ).toBeInTheDocument();
    await branch('F');
    // Each named by its chord and numeral, then the brief with the mark of its basis, as it reads.
    expect(within(branches()).getAllByRole('button').map(text)).toEqual([
      'F IV 動き出す（サブドミナント） 〔流儀〕',
      'D7 V7/V G へ向かうドミナント 〔流儀〕',
      'Fm iv 同主短調から借りた和音 〔流儀〕',
    ]);
    expect(within(branches()).getAllByRole('button')[0]).toHaveAccessibleName(
      'F IV 動き出す（サブドミナント） 〔流儀〕',
    );
    // One Tab stop: the first branch until one is picked.
    expect(
      within(branches())
        .getAllByRole('button')
        .map((b) => b.tabIndex),
    ).toEqual([0, -1, -1]);
  });

  it('names a branch with no brief by its chord and numeral alone, and shows no sentences for it', async () => {
    stubServer({
      '/progressions/next-candidates': (request) => {
        const answer = world['/progressions/next-candidates'](
          request,
        ) as Schemas['CandidateGroups'];
        return {
          groups: answer.groups.map((group) => ({
            ...group,
            candidates: group.candidates.map((c) => ({
              ...c,
              explanation: { mechanism: [], impression: [] },
            })),
          })),
        };
      },
    });
    render(<ProgressionScreen />);
    const f = await branch('F');

    expect(f).toHaveAccessibleName('F IV');

    fireEvent.click(f);

    const labels = within(panel()).getByRole('region', { name: 'F（IV） の解説' });
    expect(labels).not.toHaveTextContent('。');
  });

  it('plays the last slot and a branch when the branch is pressed, and shows its labels', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('Dm7');
    const f = await branch('F');

    fireEvent.click(f);

    expect(f).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(f).toHaveAttribute('aria-current', 'true'));
    // Dm7 from the start, F 4 beats later at 90 BPM.
    expect(audio.context.oscillators.map((o) => o.startedAt)).toEqual([
      1.05,
      expect.closeTo(3.717),
    ]);
    expect(within(branches()).getByText('聴いている')).toBeInTheDocument();
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('F（2 番目の枝）');
    const labels = within(panel()).getByRole('region', { name: 'F（IV） の解説' });
    expect(labels).toHaveTextContent('S 根音の動き 短 3 度上 共通音 2 クラシックでは、より少ない');
    expect(within(labels).getAllByRole('term').map(text)).toEqual([
      '構成音',
      '種別',
      '機能',
      '根音の動き',
      '共通音',
      'よく使われるか',
    ]);
    expect(within(labels).getAllByRole('definition')[0]).toHaveTextContent('F A C 〔定義〕');
    // The sentence of its mechanism, as the server writes it, with the mark of its basis.
    expect(
      within(labels).getByText('ダイアトニックの和音で、サブドミナントとして働き、動き出す。'),
    ).toHaveTextContent(/^ダイアトニックの和音で、サブドミナントとして働き、動き出す。 〔流儀〕$/);
    // The other candidates stay to be added from.
    expect(within(panel()).getByRole('region', { name: /^他の候補/ })).toBeInTheDocument();
  });

  it('moves between the branches with the arrows, playing each it moves to', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    const f = await branch('F');
    act(() => f.focus());

    fireEvent.keyDown(f, { key: 'ArrowDown' });

    const d7 = within(branches()).getByRole('button', { name: /^D7 V7\/V / });
    expect(d7).toHaveFocus();
    expect(d7).toHaveAttribute('aria-pressed', 'true');
    expect(d7).toHaveAttribute('tabindex', '0');
    expect(f).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(d7).toHaveAttribute('aria-current', 'true'));
    expect(audio.context.oscillators).toHaveLength(1);

    fireEvent.keyDown(d7, { key: 'ArrowUp' });
    fireEvent.keyDown(f, { key: 'ArrowUp' });

    expect(within(branches()).getByRole('button', { name: /^Fm iv / })).toHaveFocus();
  });

  it('puts a branch in with Enter, grows new branches, and focuses the first of them', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');
    const fm = await branch('Fm');
    act(() => fm.focus());

    fireEvent.keyDown(fm, { key: 'Enter' });

    expect(chords()).toEqual(['Dm7', 'Fm']);
    const first = await branch('F');
    await waitFor(() => expect(first).toHaveFocus());
    // Silently: the focus neither picks it nor plays it.
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(first).not.toHaveAttribute('aria-current');
    expect(
      within(screen.getByRole('list', { name: '本線' })).getAllByRole('listitem'),
    ).toHaveLength(2);
  });

  it('puts a branch in by a double click, or from the context panel', async () => {
    render(<ProgressionScreen />);

    fireEvent.doubleClick(await branch('F'));
    expect(chords()).toEqual(['F']);
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());

    fireEvent.click(await branch('Fm'));
    fireEvent.click(
      within(within(panel()).getByRole('region', { name: /の解説$/ })).getByRole('button', {
        name: 'Fm を足す',
      }),
    );

    expect(chords()).toEqual(['F', 'Fm']);
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());
  });

  it('keeps the other branches of the step as the footprint, to put in place of the slot', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('Dm7');
    fireEvent.keyDown(await branch('F'), { key: 'Enter' });
    // The focus goes to the first new branch once they come.
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());

    expect(within(footprint()).getAllByRole('button').map(text)).toEqual(['D7 V7/V', 'Fm iv']);
    const fm = within(footprint()).getByRole('button', { name: 'Fm iv' });
    fireEvent.click(fm);
    // Played in the slot it is beside: Dm7, then Fm.
    await waitFor(() => expect(fm).toHaveAttribute('aria-current', 'true'));
    expect(audio.context.oscillators.map((o) => o.startedAt)).toEqual([
      1.05,
      expect.closeTo(3.717),
    ]);
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Fm（2 番目の枝）',
    );
    expect(within(panel()).getByRole('region', { name: 'Fm（iv） の解説' })).toBeInTheDocument();

    fireEvent.keyDown(fm, { key: 'Enter' });

    expect(chords()).toEqual(['Dm7', 'Fm']);
    const [, card] = within(strip()).getAllByRole('listitem');
    expect(within(card ?? document.body).getByRole('combobox', { name: '長さ' })).toHaveValue('4');
    // The footprint stays one step: the chord put in before is among it now.
    expect(within(footprint()).getAllByRole('button').map(text)).toEqual(['F IV', 'D7 V7/V']);
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());
  });

  it('clears the footprint when the progression changes another way, and hides it in the plan tab', async () => {
    render(<ProgressionScreen />);
    fireEvent.keyDown(await branch('F'), { key: 'Enter' });
    expect(await screen.findByRole('toolbar', { name: '探索の足跡' })).toBeInTheDocument();

    // A branch picked in the explore tab is not named in the plan tab.
    fireEvent.click(await branch('F'));
    fireEvent.click(screen.getByRole('tab', { name: '計画' }));
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'コードを選んでいません',
    );
    expect(screen.queryByRole('toolbar', { name: '探索の足跡' })).not.toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: '枝' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '探索' }));
    expect(footprint()).toBeInTheDocument();

    addChord('Dm7');

    expect(screen.queryByRole('toolbar', { name: '探索の足跡' })).not.toBeInTheDocument();
  });

  it('keeps the chosen slot and plays nothing when the focus comes to a branch, as by Tab', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('Dm7');
    const node = within(screen.getByRole('list', { name: '本線' })).getByRole('button');
    fireEvent.click(node);
    const f = await branch('F');

    act(() => f.focus());

    expect(f).toHaveFocus();
    expect(f).toHaveAttribute('aria-pressed', 'false');
    expect(node).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Dm7（1 番目）');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'このコードだけ鳴らす' })).toBeEnabled(),
    );
    expect(audio.context.oscillators).toEqual([]);
  });

  it('lets a branch go when a node is chosen', async () => {
    render(<ProgressionScreen />);
    addChord('Dm7');
    const f = await branch('F');
    fireEvent.click(f);

    fireEvent.click(within(screen.getByRole('list', { name: '本線' })).getByRole('button'));

    expect(f).toHaveAttribute('aria-pressed', 'false');
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Dm7（1 番目）');
  });
});

/** A candidate after a chord in C, with its function and, for a branch, its mark. */
function after(
  name: string,
  numeral: string,
  kind: Schemas['CandidateKind'],
  fn: Schemas['ChordReadingLabel']['function'],
  branch?: Pick<Schemas['BranchLabel'], 'index' | 'seat'>,
): Schemas['Candidate'] {
  return {
    chord: { basis: 'definition', name },
    roman: { basis: 'computation', numeral },
    members: { basis: 'definition', notes: [] },
    explanation: { mechanism: [], impression: [] },
    reading: { basis: 'school', kind, function: fn, modes: [], fromParallelMinor: false },
    resolution: { basis: 'school', resolution: 'none' },
    ...(branch && { branch: { basis: 'school', ...branch } }),
  };
}

/** The next candidates after C, as the server marks its branches: Dm, Em, G, A, E♭. */
const afterC: Schemas['CandidateGroups'] = {
  groups: [
    {
      kind: 'diatonic',
      candidates: [
        after('Dm', 'ii', 'diatonic', 'subdominant', { index: 1, seat: 'subdominant' }),
        after('Em', 'iii', 'diatonic', 'tonic', { index: 2, seat: 'tonic' }),
        after('F', 'IV', 'diatonic', 'subdominant'),
        after('G', 'V', 'diatonic', 'dominant', { index: 3, seat: 'dominant' }),
        after('Am', 'vi', 'diatonic', 'tonic'),
        after('Dm7', 'ii7', 'diatonic', 'subdominant'),
      ],
    },
    {
      kind: 'secondary-dominant',
      candidates: [
        after('A', 'V/ii', 'secondary-dominant', 'none', { index: 4, seat: 'secondary-dominant' }),
        after('E', 'V/vi', 'secondary-dominant', 'none'),
      ],
    },
    {
      kind: 'borrowed',
      candidates: [
        after('E♭', '♭III', 'borrowed', 'none', { index: 5, seat: 'borrowed' }),
        after('Fm', 'iv', 'borrowed', 'none'),
      ],
    },
  ],
};

describe('ProgressionScreen with the other chords of a branch seat', () => {
  beforeEach(() => stubServer({ '/progressions/next-candidates': () => afterC }));
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  const seat = (name: string) => within(panel()).getByRole('toolbar', { name });

  it('shows the other chords of the S seat under Dm after C, and plays C and F on touching F', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('C');
    const dm = await branch('Dm');

    fireEvent.click(dm);

    const mates = seat('ほかのサブドミナントのコード');
    expect(
      within(panel()).getByRole('heading', { name: 'ほかのサブドミナントのコード' }),
    ).toBeInTheDocument();
    // The branch is not shown again, nor any other branch.
    expect(within(mates).getAllByRole('button').map(text)).toEqual(['F IV', 'Dm7 ii7']);

    const f = within(mates).getByRole('button', { name: 'F IV' });
    fireEvent.click(f);

    await waitFor(() => expect(f).toHaveAttribute('aria-current', 'true'));
    expect(f).toHaveAttribute('aria-pressed', 'true');
    expect(within(mates).getByText('聴いている')).toBeInTheDocument();
    // C from the start, F 4 beats later at 90 BPM, as for a branch.
    expect(audio.context.oscillators.map((o) => o.startedAt)).toEqual([
      1.05,
      expect.closeTo(3.717),
    ]);
    // The branch stays picked, and the panel on it.
    expect(dm).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Dm（2 番目の枝）',
    );

    fireEvent.click(
      within(within(panel()).getByRole('region', { name: /の解説$/ })).getByRole('button', {
        name: 'F を足す',
      }),
    );

    await waitFor(() =>
      expect(
        within(strip())
          .getAllByRole('listitem')
          .map((card) => within(card).getAllByText(/^(C|F)$/)[0]?.textContent),
      ).toEqual(['C', 'F']),
    );
    // As for a branch put in: the branches of the step stay as the footprint,
    // and the focus goes to the first new branch.
    expect(within(footprint()).getAllByRole('button').map(text)).toEqual([
      'Dm ii',
      'Em iii',
      'G V',
      'A V/ii',
      'E♭ ♭III',
    ]);
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());
  });

  it('moves between the chords of the seat with the arrows and puts one in with Enter', async () => {
    const audio = fakeAudio();
    render(<ProgressionScreen createAudioContext={audio.create} />);
    addChord('C');
    fireEvent.click(await branch('A'));
    const mates = seat('ほかのセカンダリー・ドミナント');
    expect(within(mates).getAllByRole('button').map(text)).toEqual(['E V/vi']);
    fireEvent.click(await branch('E♭'));
    const borrowed = seat('ほかの借用和音');
    const fm = within(borrowed).getByRole('button', { name: 'Fm iv' });
    act(() => fm.focus());

    fireEvent.keyDown(fm, { key: 'ArrowDown' });

    // One chord: the arrow comes back to it and plays it.
    expect(fm).toHaveFocus();
    await waitFor(() => expect(fm).toHaveAttribute('aria-current', 'true'));

    fireEvent.keyDown(fm, { key: 'Enter' });

    await waitFor(() =>
      expect(
        within(strip())
          .getAllByRole('listitem')
          .map((card) => within(card).getAllByText(/^(C|Fm)$/)[0]?.textContent),
      ).toEqual(['C', 'Fm']),
    );
  });

  it('shows no chords of a seat for a branch of the footprint', async () => {
    render(<ProgressionScreen />);
    addChord('C');
    fireEvent.keyDown(await branch('Dm'), { key: 'Enter' });
    await waitFor(() => expect(within(branches()).getAllByRole('button')[0]).toHaveFocus());

    fireEvent.click(within(footprint()).getByRole('button', { name: 'Em iii' }));

    expect(within(panel()).getByRole('region', { name: 'Em（iii） の解説' })).toBeInTheDocument();
    expect(within(panel()).queryByRole('toolbar')).not.toBeInTheDocument();
  });
});
