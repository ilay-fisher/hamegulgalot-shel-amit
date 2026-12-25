/** Whether the screen is tall enough to hold the sticky stage. */
import { useEffect, useState } from 'react';

/**
 * The rule: the stage holds only on a screen at least 560px tall, and at least 640px tall where the
 * picture sits above the words (the same widths as the stacked layout in Process.css). Anything shorter,
 * a phone on its side included, is laid out still, so the picture is never squeezed into a strip.
 */
const SHORT = [
  '(max-height: 559px)',
  '(max-width: 639px) and (max-height: 639px)',
  '(max-width: 900px) and (orientation: portrait) and (max-height: 639px)',
].join(', ');

const tooShort = () => typeof window.matchMedia === 'function' && window.matchMedia(SHORT).matches;

/** Live: false while the viewport is too short for the stage. */
export function useStageFits(): boolean {
  const [fits, setFits] = useState(() => !tooShort());
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(SHORT);
    const update = () => setFits(!query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return fits;
}
