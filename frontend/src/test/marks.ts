import type { MatcherFunction } from '@testing-library/react';

/**
 * Matches the line of short marks (Marks) whose text is the marks given,
 * joined by spaces: each mark is an element of its own, so the line is not
 * one text node.
 */
export function marksLine(text: string): MatcherFunction {
  return (_content, element) =>
    element?.classList.contains('marks') === true &&
    element.textContent.replace(/\s+/g, ' ').trim() === text;
}
