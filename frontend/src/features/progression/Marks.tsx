import { Fragment } from 'react';

/**
 * Short marks, each one unit that does not wrap inside (根音の動き 長 2 度上). The
 * spaces between them stay in the text, so that the line reads as before.
 */
export function Marks({ marks, as: Tag = 'span' }: { marks: string[]; as?: 'span' | 'p' }) {
  return (
    <Tag className="marks">
      {marks.map((mark, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span>{mark}</span>
        </Fragment>
      ))}
    </Tag>
  );
}
