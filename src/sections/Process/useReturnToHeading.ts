/** D25: a switch between the stage and the still layout returns the visitor to the section's heading. */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { createAnchorTracker } from '../../lib/anchorTracker';
import { ScrollTrigger } from '../../lib/gsap';
import { createLogger } from '../../lib/logger';
import { jumpScroll } from '../../lib/smoothScroll';

const log = createLogger('process');

/** How long after the last resize event the page counts as settled (past ScrollTrigger's own 200ms). */
const SETTLE_MS = 400;

const viewport = () => `${window.innerWidth}x${window.innerHeight}`;

/**
 * When `live` changes while the section is on screen (it covers the middle of it), scrolls to where the
 * `#process` anchor lands, so the heading sits under the header. Anywhere else nothing moves. Whether
 * the section was on screen is noted while the window holds still, because by the time the layout has
 * switched the old layout is gone.
 */
export function useReturnToHeading(root: RefObject<HTMLElement | null>, live: boolean): void {
  const onScreen = useRef(false);
  const mode = useRef(live);

  useEffect(() => {
    let size = viewport();
    let settle = 0;
    const note = () => {
      const box = root.current?.getBoundingClientRect();
      // While the window is changing size the page is half old, half new: not a reading.
      if (!box || size !== viewport()) return;
      const middle = window.innerHeight / 2;
      onScreen.current = box.top < middle && box.bottom > middle;
    };
    const resized = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        size = viewport();
        note();
      }, SETTLE_MS);
    };
    // Late images, fonts and sections above move this one without a scroll.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(note) : undefined;
    observer?.observe(document.body);
    window.addEventListener('scroll', note, { passive: true });
    window.addEventListener('resize', resized);
    note();
    return () => {
      window.clearTimeout(settle);
      observer?.disconnect();
      window.removeEventListener('scroll', note);
      window.removeEventListener('resize', resized);
    };
  }, [root]);

  useLayoutEffect(() => {
    const section = root.current;
    if (!section || mode.current === live) return;
    mode.current = live;
    if (!onScreen.current) return;
    log.info('layout switched, returned to the heading', { live });
    // The sections above are still resizing, so the target is followed until the page is quiet, as the
    // anchor links do. The visitor's own input ends it.
    const tracker = createAnchorTracker({
      read: () => {
        const offset =
          parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        return Math.max(0, Math.round(section.getBoundingClientRect().top + window.scrollY - offset));
      },
      current: () => window.scrollY,
      scrolling: () => false,
      go: (top) => {
        // Not `window.scrollTo`: a wheel glide still running would carry the page away again.
        jumpScroll(top);
        ScrollTrigger.update();
      },
      immediate: true,
      settleMs: SETTLE_MS * 2,
    });
    let frame = 0;
    const step = (now: number) => {
      if (tracker.step(now) === 'active') frame = requestAnimationFrame(step);
    };
    tracker.start(performance.now());
    frame = requestAnimationFrame(step);
    const stop = () => {
      tracker.cancel();
      cancelAnimationFrame(frame);
    };
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    inputs.forEach((n) => window.addEventListener(n, stop, { passive: true }));
    return () => {
      stop();
      inputs.forEach((n) => window.removeEventListener(n, stop));
    };
  }, [root, live]);
}
