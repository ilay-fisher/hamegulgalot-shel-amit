/** Keeps the visitor on the same step when the section switches between the stage and the still layout. */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { ScrollTrigger } from '../../lib/gsap';
import { createLogger } from '../../lib/logger';
import { stepAt } from './playback';

const log = createLogger('process');

/** How long after the last resize event the page counts as settled (past ScrollTrigger's own 200ms). */
const SETTLE_MS = 400;

/** Where the section lay while the window last held still, in document pixels. */
interface Geometry {
  top: number;
  height: number;
  viewport: number;
}

/**
 * A resize or rotation can change the section's height, and the sections above it, under the visitor.
 * The geometry is therefore measured while the window holds still; after a switch of layout the scroll
 * position is read against that old geometry, and a visitor who was inside the section (it covered the
 * middle of the screen) is put back on their step: its stretch of the stage, or its text when still.
 */
export function useKeepStep(
  root: RefObject<HTMLElement | null>,
  count: number,
  live: boolean,
): void {
  const geometry = useRef<Geometry | null>(null);
  const place = useRef({ step: 0, live });

  useLayoutEffect(() => {
    const section = root.current;
    const old = geometry.current;
    if (!section || !old || place.current.live === live) return;
    const wasLive = place.current.live;
    place.current.live = live;
    const middle = window.scrollY + old.viewport / 2;
    if (middle < old.top || middle > old.top + old.height) return;
    // The still layout has no active step, so the one last seen on the stage stands.
    if (wasLive) {
      place.current.step = stepAt((window.scrollY - old.top) / (old.height - old.viewport), count);
    }
    const kept = place.current.step;
    const box = section.getBoundingClientRect();
    const item = section.querySelectorAll('li')[kept];
    const top = live
      ? box.top + window.scrollY + ((kept + 0.5) / count) * (box.height - window.innerHeight)
      : (item ?? section).getBoundingClientRect().top + window.scrollY - window.innerHeight / 3;
    window.scrollTo({ top, behavior: 'instant' });
    ScrollTrigger.update();
    log.info('layout switched, step kept', { step: kept + 1, live });
  }, [root, live, count]);

  useEffect(() => {
    let size = `${window.innerWidth}x${window.innerHeight}`;
    let settle = 0;
    const measure = () => {
      const box = root.current?.getBoundingClientRect();
      // A measurement taken while the window is changing size would mix old and new layout.
      if (!box || size !== `${window.innerWidth}x${window.innerHeight}`) return;
      geometry.current = {
        top: box.top + window.scrollY,
        height: box.height,
        viewport: window.innerHeight,
      };
    };
    const resized = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        size = `${window.innerWidth}x${window.innerHeight}`;
        measure();
      }, SETTLE_MS);
    };
    // Late images, fonts and sections above move this one.
    const observer =
      typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    observer?.observe(document.body);
    window.addEventListener('resize', resized);
    measure();
    return () => {
      window.clearTimeout(settle);
      observer?.disconnect();
      window.removeEventListener('resize', resized);
    };
  }, [root, live]);
}
