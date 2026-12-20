import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

/**
 * Whether the top of the element has gone up past the top of the window: on
 * a narrow screen the chord row then shows again as a strip (#342). Read on
 * every scroll and resize, since a jump from above the window to below it
 * crosses no intersection an observer would report.
 */
export function useScrolledPast(ref: RefObject<Element | null>): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const look = () => {
      const element = ref.current;
      setPast(element !== null && element.getBoundingClientRect().top < 0);
    };
    look();
    window.addEventListener('scroll', look, { passive: true });
    window.addEventListener('resize', look);
    return () => {
      window.removeEventListener('scroll', look);
      window.removeEventListener('resize', look);
    };
  }, [ref]);
  return past;
}
