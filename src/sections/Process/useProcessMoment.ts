/**
 * The page's main scroll moment, adapted from the taste kit's two dealt moments (moments/photo-chapters
 * and moments/picture-develops) to one video and three steps:
 *
 * - photo-chapters: a sticky stage (CSS, no ScrollTrigger pin), one chapter in hand at a time, and a
 *   frame that moves with the scroll. Here ScrollTrigger scrubs the video's framing and three progress
 *   rules, and picks the active step.
 * - picture-develops (film look): the step 1 still comes up from a faint grey print once; the clip
 *   waits for it, so the two never move at the same time.
 */
import { useGSAP } from '@gsap/react';
import { useRef, useState, type RefObject } from 'react';
import { gsap, ScrollTrigger } from '../../lib/gsap';
import { createLogger } from '../../lib/logger';
import { SPRING_SOFT, settleTime, springEase } from '../../lib/spring';
import { stepAt } from './playback';

const log = createLogger('process');

/** How far the framing moves in over the whole section. */
const PUSH_IN = 1.08;
/** The film look's starting print, from moments/picture-develops. */
const PRINT = 'grayscale(1) contrast(0.55) brightness(1.32)';
const DEVELOPED = 'grayscale(0) contrast(1) brightness(1)';

/** What the section needs to render the moment. */
export interface ProcessMoment {
  /** Active step, 0-based. */
  step: number;
  /** The stage is on screen and developed, so the clip may play. */
  playing: boolean;
}

/** Arms the moment inside `root` while `live`; otherwise does nothing. */
export function useProcessMoment(
  root: RefObject<HTMLElement | null>,
  count: number,
  live: boolean,
): ProcessMoment {
  const [step, setStep] = useState(0);
  const [inView, setInView] = useState(false);
  const [developed, setDeveloped] = useState(false);
  // Once per page load: a layout switch rebuilds the triggers but must not replay the print.
  const armed = useRef(false);

  useGSAP(
    () => {
      const section = root.current;
      if (!section || !live) return;
      const q = gsap.utils.selector(section);
      const film = q('.process__still')[0];
      const framing = q('.process__framing')[0];
      if (!film || !framing) return;

      const scrub = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => setStep(stepAt(self.progress, count)),
          onRefresh: (self) => setStep(stepAt(self.progress, count)),
        },
      });
      scrub.fromTo(framing, { scale: 1 }, { scale: PUSH_IN, duration: count }, 0);
      q('.process__rule-fill').forEach((fill, i) =>
        scrub.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1 }, i),
      );

      // The print develops once, when the frame is well into view; playback follows it.
      if (armed.current) setDeveloped(true);
      else {
        gsap.set(film, { filter: PRINT, scale: 1.06 });
        const develop = gsap
          .timeline({ paused: true, onComplete: () => setDeveloped(true) })
          .to(film, { filter: DEVELOPED, duration: 1.6, ease: 'power1.inOut', clearProps: 'filter' }, 0)
          .to(film, { scale: 1, duration: settleTime(SPRING_SOFT), ease: springEase(SPRING_SOFT) }, 0);
        ScrollTrigger.create({
          trigger: section,
          start: 'top 45%',
          once: true,
          onEnter: () => {
            armed.current = true;
            log.info('moment armed');
            develop.play();
          },
        });
      }
      ScrollTrigger.create({
        trigger: section,
        start: 'top 45%',
        end: 'bottom 55%',
        onToggle: (self) => setInView(self.isActive),
        onRefresh: (self) => setInView(self.isActive),
      });
    },
    { scope: root, dependencies: [live, count], revertOnUpdate: true },
  );

  return { step, playing: live && inView && developed };
}
