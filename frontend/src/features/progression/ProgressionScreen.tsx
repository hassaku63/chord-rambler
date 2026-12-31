import type { ReactNode, RefObject } from 'react';
import { useState } from 'react';
import type { SlotReading } from '@/shared/api/client';
import type { AudioContextFactory } from './usePlayer';
import type { ReadingState } from './useProgressionReading';
import { useProgressionReading } from './useProgressionReading';
import type { ProgressionState } from './useProgression';
import { KEYS, barTicks, maxBeatsAt, useProgression } from './useProgression';
import type { PlaybackState } from './usePlayback';
import { triedAt, usePlayback } from './usePlayback';
import type { BranchesState } from './useBranches';
import { useBranches } from './useBranches';
import { usePlanFill } from './usePlanFill';
import { BranchDetail } from './BranchDetail';
import { CandidateList } from './CandidateList';
import { candidateMarks, candidateRows } from './labels';
import { SlotFill } from './SlotFill';
import { useVariations } from './useVariations';
import { VariationList } from './VariationList';
import { PlaybackControls } from './PlaybackControls';
import { Canvas } from './Canvas';
import { SlotCard, slotName } from './SlotCard';
import { SlotDetail } from './SlotDetail';
import { COLOUR_ROLE_NOTICE, TERMS, isColourRole, shortenedNotice } from './terms';
import './progression.css';

function ReadingAlert({ reading }: { reading: ReadingState }) {
  switch (reading.state) {
    case 'refused':
      return <p role="alert">{reading.detail}</p>;
    case 'unreachable':
      return <p role="alert">読みを得られませんでした。</p>;
    default:
      return null;
  }
}

/** The two tabs on the same progression: exploring from the last slot, and planning. */
type Tab = 'explore' | 'plan';

const TABS: readonly { id: Tab; word: string }[] = [
  { id: 'explore', word: '探索' },
  { id: 'plan', word: '計画' },
];

/** The tabs, with the arrow keys moving between them (the WAI-ARIA tabs pattern). */
function Tabs({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  return (
    <div className="tabs" role="tablist" aria-label="やり方">
      {TABS.map(({ id, word }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`tab-${id}`}
          aria-selected={tab === id}
          aria-controls="workbench-panel"
          tabIndex={tab === id ? 0 : -1}
          onClick={() => onTab(id)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              // With two tabs, either arrow goes to the other.
              const other =
                e.currentTarget.nextElementSibling ?? e.currentTarget.previousElementSibling;
              onTab(id === 'explore' ? 'plan' : 'explore');
              if (other instanceof HTMLElement) {
                other.focus();
              }
            }
          }}
        >
          {word}
        </button>
      ))}
    </div>
  );
}

type Props = {
  /** Makes the AudioContext the playing sounds through; tests pass a stand-in. */
  createAudioContext?: AudioContextFactory;
};

/**
 * The workbench (docs/product/screen-promise.md): the key, the
 * chord name and the two tabs on top; the canvas and the strip on the left;
 * the context panel, which follows the chosen slot, on the right.
 */
export function ProgressionScreen({ createAudioContext }: Props) {
  const state = useProgression();
  const { progression, selected } = state;
  const reading = useProgressionReading(progression);
  const playback = usePlayback(progression, createAudioContext);
  const branches = useBranches(state, playback);
  const { fill, headingRef } = usePlanFill(state);
  const [chordName, setChordName] = useState('');
  const [tab, setTab] = useState<Tab>('explore');
  const readings = reading.state === 'read' ? reading.reading.slots : [];
  const unreadable = reading.state === 'refused' ? reading.slot : null;
  const ticks = barTicks(progression.slots);
  const select = (i: number) => {
    branches.unpick();
    state.select(selected === i ? null : i);
  };

  return (
    <div className="workbench">
      {/* Outside the tabs: the same key and undo in both (screen-promise.md, 2). */}
      <div className="key-and-undo">
        <label>
          キー
          <select value={progression.key} onChange={(e) => state.setKey(e.target.value)}>
            {KEYS.map((key) => (
              <option key={key} value={key}>
                {key} major
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={!state.canUndo} onClick={state.undo}>
          元に戻す
        </button>
      </div>

      <form
        className="add-slot"
        onSubmit={(e) => {
          e.preventDefault();
          state.addChord(chordName);
          setChordName('');
        }}
      >
        <label>
          コード名
          <input value={chordName} onChange={(e) => setChordName(e.target.value)} />
        </label>
        <button type="submit">コードを足す</button>
        <button type="button" onClick={state.addNoChord}>
          N.C. を足す
        </button>
        <button type="button" onClick={state.addUnchosen}>
          まだ選んでいないコードを足す
        </button>
      </form>

      <Tabs tab={tab} onTab={setTab} />

      <div
        className="workbench-main"
        id="workbench-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
      >
        <div className="workbench-flow">
          <Canvas
            slots={progression.slots}
            readings={readings}
            selected={selected}
            sounding={playback.sounding}
            onSelect={select}
            branches={tab === 'explore' ? branches : null}
            roles={tab === 'plan'}
          />

          <section className="strip" aria-labelledby="strip-heading">
            <h2 id="strip-heading" className="area-heading">
              時間と再生
            </h2>
            <ReadingAlert reading={reading} />
            {progression.slots.length === 0 && (
              <p className="strip-empty">コードはまだありません。</p>
            )}
            <ol className="slot-strip" role="list" aria-label="進行">
              {progression.slots.map((slot, i) => (
                <SlotCard
                  // Slots have no identity of their own; the position is the slot.
                  key={i}
                  slot={slot}
                  maxBeats={maxBeatsAt(progression.slots, i)}
                  ticks={ticks[i] ?? []}
                  reading={readings[i]}
                  unreadable={unreadable === i}
                  selected={selected === i}
                  sounding={playback.sounding === i}
                  onSelect={() => select(i)}
                  onRemove={() => state.remove(i)}
                  onBeats={(beats) => state.setBeats(i, beats)}
                  onRole={(role) => state.setRole(i, role)}
                />
              ))}
            </ol>

            <PlaybackControls playback={playback} selected={selected} />

            {/* Always there, so that the sentence is read out when it comes (WCAG 4.1.3). */}
            <p role="status" className="slot-notice">
              {shortenedNotice(state.shortened)}
            </p>
          </section>
        </div>

        <ContextPanel {...{ tab, state, readings, playback, branches, headingRef }} onFill={fill} />
      </div>
    </div>
  );
}

/**
 * What a colour role of the chosen slot does not change yet, and the labels
 * and the variations of the chosen slot, if any, with what goes between them:
 * in the plan tab the candidates to fill the slot, its main work, come before
 * the variations (#252, D1).
 */
function ChosenSlot({
  state,
  readings,
  children,
}: {
  state: ProgressionState;
  readings: SlotReading[];
  children?: ReactNode;
}) {
  const { progression, selected } = state;
  const chosen = selected === null ? undefined : progression.slots[selected];
  const chord = chosen?.chord;
  // A slot added from the candidates keeps its variations from that chord (#115).
  const base = chord === undefined || selected === null ? null : (state.bases[selected] ?? chord);
  const variations = useVariations(progression.key, base);

  return (
    <>
      {chosen?.role !== undefined && isColourRole(chosen.role) && (
        <p>色合いの役割は、{COLOUR_ROLE_NOTICE}。</p>
      )}

      {chosen && selected !== null && <SlotDetail slot={chosen} reading={readings[selected]} />}

      {children}

      {chord !== undefined &&
        selected !== null &&
        base !== null &&
        variations.state === 'given' && (
          <VariationList
            base={base}
            current={chord}
            variations={variations.variations}
            onChoose={(name) => state.replaceChord(selected, name)}
          />
        )}
    </>
  );
}

/**
 * The words of the panel's heading: in the plan tab which slot and its role
 * first, since filling moves the choice on (#252, D2), the chord on a line of
 * its own; otherwise the chord and which slot, or the branch picked.
 */
function PanelHeading({
  tab,
  state,
  readings,
  picked,
}: {
  tab: Tab;
  state: ProgressionState;
  readings: SlotReading[];
  picked: BranchesState['picked'];
}) {
  const { progression, selected } = state;
  const chosen = selected === null ? undefined : progression.slots[selected];
  if (chosen !== undefined && selected !== null) {
    const name = slotName(chosen, readings[selected]);
    const at = `${String(selected + 1)} 番目`;
    if (tab === 'plan') {
      return (
        <>
          {at}
          {chosen.role !== undefined && `・${TERMS.role[chosen.role]}`}{' '}
          <span className="context-chord">{name}</span>
        </>
      );
    }
    return `${name}（${at}）`;
  }
  if (picked !== null) {
    return `${picked.candidate.chord.name}（${String(picked.at + 1)} 番目の枝）`;
  }
  return progression.slots.length === 0 ? '始まり' : 'コードを選んでいません';
}

type PanelProps = {
  tab: Tab;
  state: ProgressionState;
  readings: SlotReading[];
  playback: PlaybackState;
  branches: BranchesState;
  /** The heading, which the focus goes to when filling moves the choice on. */
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Fills a slot in the plan tab. */
  onFill: (index: number, chord: string) => void;
};

/**
 * The context panel, which follows what is chosen: always which slot or
 * branch it is; for a chosen slot its labels and variations, and in the plan
 * tab the candidates to fill it; in the explore tab, the branch picked and,
 * with no slot chosen, all the candidates for the slot after the last, as the
 * other candidates.
 */
function ContextPanel({
  tab,
  state,
  readings,
  playback,
  branches,
  headingRef,
  onFill,
}: PanelProps) {
  const { progression, selected } = state;
  const { beats, candidates, busy } = branches.next;
  // Branches are picked in the explore tab only.
  const picked = tab === 'explore' ? branches.picked : null;
  // The candidate groups opened or closed, kept here so that a new answer keeps them.
  const [opened, setOpened] = useState<Partial<Record<string, boolean>>>({});

  return (
    <aside className="context-panel" aria-labelledby="context-heading">
      <p className="context-where">{TABS.find(({ id }) => id === tab)?.word}のタブ</p>
      <h2 id="context-heading" ref={headingRef} tabIndex={-1}>
        <PanelHeading tab={tab} state={state} readings={readings} picked={picked} />
      </h2>

      <ChosenSlot state={state} readings={readings}>
        <SlotFill
          progression={progression}
          selected={tab === 'plan' ? selected : null}
          playback={playback}
          onFill={onFill}
        />
      </ChosenSlot>

      {picked !== null && (
        <BranchDetail
          picked={picked}
          seat={branches.seat}
          busy={busy}
          onConfirm={() => branches.confirm(picked.place, picked.candidate.chord.name)}
        />
      )}

      {tab === 'plan' && selected === null && <p>コードを選ぶと、替える候補が出ます。</p>}

      {tab === 'explore' && selected === null && candidates.state === 'given' && (
        <CandidateList
          words={{
            heading: `他の候補（末尾に足す、${beats} 拍）`,
            list: (kind) => `${kind}の候補`,
            add: '足す',
            trial: (chord) => `${chord} を聴く`,
          }}
          groups={candidates.groups}
          marksOf={candidateMarks}
          rowsOf={candidateRows}
          busy={busy}
          opened={opened}
          onToggle={(kind, open) => setOpened((o) => ({ ...o, [kind]: open }))}
          auditioning={triedAt(playback.auditioning, progression.slots.length)}
          onAdd={(name) => state.addCandidate(name, beats)}
          onAudition={(name) => playback.audition(name, beats)}
          onStop={playback.stop}
        />
      )}
    </aside>
  );
}
