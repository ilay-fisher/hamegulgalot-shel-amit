/**
 * Ported from ilay-fisher-portfolio src/components/Reveal. The `lines` and `stagger` variants are
 * left out on purpose: DECISIONS D6 allows reveals on headings and whole pictures only.
 */
import { useGSAP } from '@gsap/react';
import { useRef, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { gsap, ScrollTrigger, SplitText } from '../../lib/gsap';
import { createLogger } from '../../lib/logger';
import { usePrefersReducedMotion } from '../../lib/motion';
import { SPRING_SOFT, settleTime, springEase } from '../../lib/spring';
import './Reveal.css';

/**
 * How an element arrives. Both moving variants rise with weight: a spring with a slight overshoot.
 * - `up`: the element rises and fades in.
 * - `fade`: opacity only (for a picture that is already in place).
 * - `words`: words rise one after another (section headings).
 */
export type RevealVariant = 'up' | 'fade' | 'words';

/** Props for {@link Reveal}. */
export interface RevealProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'> {
  variant?: RevealVariant;
  /** Element to render. Default `div`. */
  as?: ElementType;
  className?: string;
  children?: ReactNode;
}

const log = createLogger('reveal');
const SPRING = springEase(SPRING_SOFT);
const SETTLE = settleTime(SPRING_SOFT);

/** The one observer shared by all reveals, and how many reveals are using it. */
let stopWatching: (() => void) | null = null;
let watchers = 0;

/**
 * Re-measures every reveal trigger whenever the page height changes (late fonts, images, canvases, counters). ScrollTrigger
 * only measures on creation, on `load` and on window resize, so a layout shift after that left a trigger further down
 * than where its element really sits and the reveal never played (seen on CI: a lone bench-label stuck at opacity 0
 * until a resize). One shared observer, debounced, started by the first reveal and disconnected
 * with the last one.
 */
function watchLayout(): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  watchers += 1;
  if (!stopWatching) {
    let timer = 0;
    /** A refresh re-seats the scroll position, so it never runs while a scroll (smooth scroller, anchor jump) is in flight. */
    const refresh = () => {
      if (ScrollTrigger.isScrolling()) timer = window.setTimeout(refresh, 150);
      else ScrollTrigger.refresh();
    };
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 150);
    });
    observer.observe(document.body);
    stopWatching = () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }
  /** Releases this reveal's share; the last one out disconnects. */
  return () => {
    watchers -= 1;
    if (watchers > 0) return;
    stopWatching?.();
    stopWatching = null;
  };
}

/**
 * The shared scroll-in reveal (headings and whole pictures only, D6). Plays once when the element reaches 85% of the viewport, with the
 * soft spring (see `src/lib/spring.ts`). Under reduced motion (or without JS) the content is simply
 * visible in its finished state.
 */
export function Reveal({
  variant = 'up',
  as: Tag = 'div',
  className,
  children,
  ...rest
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (reduced) {
        el.dataset.revealReady = 'true';
        return;
      }
      const unwatch = watchLayout();
      const scrollTrigger = { trigger: el, start: 'top 88%', once: true };

      /**
       * Rise on the spring. Opacity rides the same curve: the overshoot past 1 is clamped by the
       * browser, so it simply arrives a touch early while the movement settles. The end state is
       * explicit (`fromTo`): `gsap.from` would read it from the computed style, and while the CSS
       * pre-hide still applies to the element itself that is opacity 0 (a tween from 0 to 0).
       */
      const rise = (targets: gsap.TweenTarget, from: gsap.TweenVars, stagger = 0) =>
        gsap.fromTo(
          targets,
          { ...from, opacity: 0 },
          { y: 0, opacity: 1, duration: SETTLE, ease: SPRING, stagger, scrollTrigger },
        );

      if (variant === 'words') {
        let cancelled = false;
        let split: SplitText | undefined;
        const fonts = document.fonts?.ready ?? Promise.resolve();
        void fonts
          .then(() => {
            if (cancelled) return;
            split = SplitText.create(el, {
              type: 'words',
              autoSplit: true,
              onSplit: (self) => rise(self.words, { y: '0.55em' }, 0.055),
            });
            el.dataset.revealReady = 'true';
          })
          .catch((error: unknown) => {
            // Never leave a heading hidden because splitting failed.
            log.error('reveal split failed', error);
            el.dataset.revealReady = 'true';
          });
        return () => {
          cancelled = true;
          split?.revert();
          unwatch();
        };
      }

      if (variant === 'fade') {
        gsap.fromTo(
          el,
          { opacity: 0 },
          { opacity: 1, duration: 0.7, ease: 'power2.out', scrollTrigger },
        );
      } else {
        rise(el, { y: 40 });
      }
      el.dataset.revealReady = 'true';
      return unwatch;
    },
    // revertOnUpdate: a switch to reduced motion must undo the hidden start state, not keep it.
    { scope: ref, dependencies: [reduced, variant], revertOnUpdate: true },
  );

  return (
    <Tag ref={ref} data-reveal={variant} className={className} {...rest}>
      {children}
    </Tag>
  );
}
