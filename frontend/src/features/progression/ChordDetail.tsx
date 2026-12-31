import { Fragment, useId } from 'react';
import type { Candidate } from '@/shared/api/client';
import type { LabelRow } from './labels';
import { TERMS, basisTitle, wordFor } from './terms';

type Sentence = Candidate['explanation']['mechanism'][number];
type Impression = Candidate['explanation']['impression'][number];

/** What the panel explains: a chord with the engine's sentences, or, before they come, its labels. */
export type DetailSubject = {
  /** The chord and where it is: 「Am（2 番目）」, 「G（足すなら 5 番目）」. */
  title: string;
  members: string[];
  /** The members of a pitch class the chord before sounds too (#348). */
  held: string[];
  sentences: Sentence[] | null;
  /** The expected impressions, apart from the sentences of how it works (#390). */
  impressions: Impression[];
  /** The labels to show while the engine's sentences are not there (a rest's role fit). */
  rows: LabelRow[];
};

function Said({ sentence }: { sentence: Sentence }) {
  const basis = wordFor(TERMS.basis, sentence.basis) ?? sentence.basis;
  return (
    <li>
      {sentence.text}
      <span className="sk-basis" title={basisTitle(sentence.basis)}>
        {basis}
      </span>
    </li>
  );
}

/** An impression: its sentence, its basis, and the source it comes from, as a link. */
function Felt({ impression }: { impression: Impression }) {
  const basis = wordFor(TERMS.basis, impression.basis) ?? impression.basis;
  return (
    <li>
      {impression.text}
      <span className="sk-basis" title={basisTitle(impression.basis)}>
        {basis}
      </span>
      <small className="sk-source">
        出どころ{' '}
        <a href={impression.source.url} target="_blank" rel="noopener noreferrer">
          {impression.source.title}
          <span className="sk-sr">（新しいタブで開く）</span>
        </a>
      </small>
    </li>
  );
}

/**
 * The panel beside the palette: how the chord works where it is. The
 * sentences are the engine's (docs/architecture/explanations.md); the screen
 * writes none. Those about the chord's work show first; the other facts (the
 * root motion, the common tones, how common it is, the notes outside the key)
 * open below. The expected impressions, when the chord has one, show apart
 * under 響きの印象, each with its source.
 */
export function ChordDetail({ subject }: { subject: DetailSubject | null }) {
  const feltId = useId();
  if (subject === null) {
    return (
      <section className="sk-detail" aria-label="解説">
        <h2>解説</h2>
        <p className="sk-note">コードを押すと、ここにそのコードの解説が出ます。</p>
      </section>
    );
  }
  const { title, members, held, sentences, impressions, rows } = subject;
  const first = sentences?.filter((s) => s.basis === 'school' || s.basis === 'definition') ?? [];
  const rest = sentences?.filter((s) => !first.includes(s)) ?? [];
  return (
    <section className="sk-detail" aria-label="解説">
      <h2>{title} の解説</h2>
      {members.length > 0 && (
        <p className="sk-members">
          構成音{' '}
          <span>
            {members.map((note, i) => (
              <Fragment key={note}>
                {i > 0 && ' '}
                {held.includes(note) ? (
                  <span className="sk-held">
                    {note}
                    <span className="sk-sr">（共通音）</span>
                  </span>
                ) : (
                  note
                )}
              </Fragment>
            ))}
          </span>
          {held.length > 0 && (
            // The underline's key, for the eye; a reader hears 「共通音」 after each note (#375).
            <small className="sk-held-key" aria-hidden="true">
              下線は共通音
            </small>
          )}
        </p>
      )}
      {sentences === null ? (
        <dl className="sk-rows-list">
          {rows.map((row) => (
            <div key={row.term}>
              <dt>{row.term}</dt>
              <dd>
                {row.word}
                <span className="sk-basis" title={basisTitle(row.basis)}>
                  {row.basis}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <ul className="sk-sentences">
            {first.map((s) => (
              <Said key={s.text} sentence={s} />
            ))}
          </ul>
          {rest.length > 0 && (
            <details className="sk-more">
              <summary>もっと詳しく</summary>
              <ul className="sk-sentences">
                {rest.map((s) => (
                  <Said key={s.text} sentence={s} />
                ))}
              </ul>
            </details>
          )}
          {impressions.length > 0 && (
            <>
              <h3 id={feltId}>響きの印象</h3>
              <ul className="sk-sentences" aria-labelledby={feltId}>
                {impressions.map((i) => (
                  <Felt key={`${i.text} ${i.source.url}`} impression={i} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
