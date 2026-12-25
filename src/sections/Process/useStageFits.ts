/** Whether the screen is tall enough to hold the sticky stage. */
import { useEffect, useState } from 'react';

/** Under this height (a phone turned sideways) the section is laid out still. */
const SHORT = '(max-height: 559px)';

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
