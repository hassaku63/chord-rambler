import { useId, useState } from 'react';
import type { StockLabel } from '@/shared/api/client';
import type { ReadingState } from './useProgressionReading';
import { TERMS, basisTitle, wordFor } from './terms';

/** The places a run covers, counted from 1 as the screen says them: 「1〜4 番目」, or 「3 番目」 for one. */
export function placesOf(first: number, last: number): string {
  return first === last ? `${first + 1} 番目` : `${first + 1}〜${last + 1} 番目`;
}

/**
 * The one line under the chord row: the stock progressions the reading found,
 * each with the bars it covers and its source as a link (#405). The screen
 * names nothing the reading does not (docs/architecture/theory-conventions.md,
 * 9); nothing shows while the reading finds none. While a changed sketch is
 * being read again, the line keeps what it showed, so that the palette below
 * does not move at each change.
 */
export function Stocks({ reading }: { reading: ReadingState }) {
  const head = useId();
  const [shown, setShown] = useState<StockLabel[]>([]);
  const latest = reading.state === 'read' ? reading.reading.stocks : null;
  if (latest !== null && latest !== shown) {
    setShown(latest);
  }
  const stocks = latest ?? (reading.state === 'waiting' ? shown : []);
  if (stocks.length === 0) {
    return null;
  }
  return (
    <div className="sk-stocks">
      <span className="sk-stocks-head" id={head}>
        定番の進行
      </span>
      <ul aria-labelledby={head}>
        {stocks.map((stock) => (
          <li key={stock.first}>
            <span className="sk-stock-name">{stock.name}</span>（{placesOf(stock.first, stock.last)}
            ）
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
