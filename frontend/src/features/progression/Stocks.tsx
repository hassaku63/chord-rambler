import { useId } from 'react';
import type { ReadingState } from './useProgressionReading';
import { TERMS, basisTitle, wordFor } from './terms';

/** The bars a run covers, counted from 1 as the tiles are: 「1〜4 小節目」, or 「3 小節目」 for one. */
export function barsOf(first: number, last: number): string {
  return first === last ? `${first + 1} 小節目` : `${first + 1}〜${last + 1} 小節目`;
}

/**
 * The one line under the chord row: the stock progressions the reading found,
 * each with the bars it covers and its source as a link (#405). The screen
 * names nothing the reading does not (docs/architecture/theory-conventions.md,
 * 9); nothing shows while the reading finds none.
 */
export function Stocks({ reading }: { reading: ReadingState }) {
  const head = useId();
  if (reading.state !== 'read' || reading.reading.stocks.length === 0) {
    return null;
  }
  return (
    <div className="sk-stocks">
      <span className="sk-stocks-head" id={head}>
        定番の進行
      </span>
      <ul aria-labelledby={head}>
        {reading.reading.stocks.map((stock) => (
          <li key={stock.first}>
            <span className="sk-stock-name">{stock.name}</span>（{barsOf(stock.first, stock.last)}）
            <span className="sk-basis" title={basisTitle(stock.basis)}>
              {wordFor(TERMS.basis, stock.basis) ?? stock.basis}
            </span>
            <small className="sk-source">
              出どころ{' '}
              <a href={stock.source.url} target="_blank" rel="noopener noreferrer">
                {stock.source.title}
                <span className="sk-sr">（新しいタブで開く）</span>
              </a>
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}
