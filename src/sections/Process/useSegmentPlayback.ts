/** Plays the active step's stretch of the process video forwards, then rests on its last frame. */
import { useEffect, type RefObject } from 'react';
import { createLogger } from '../../lib/logger';
import { END_SLACK, restAt, seekTarget, segmentOf } from './playback';

const log = createLogger('process');

/**
 * Drives `ref` to step `step` of `count` while `active` (the stage is on screen and developed).
 * Nothing loops: each stretch is under two seconds, so no pause control is needed (WCAG 2.2.2).
 */
export function useSegmentPlayback(
  ref: RefObject<HTMLVideoElement | null>,
  step: number,
  count: number,
  active: boolean,
): void {
  useEffect(() => {
    const video = ref.current;
    if (!video || !active) return;
    let frame = 0;
    let cancelled = false;

    const run = () => {
      const [from, to] = segmentOf(step, count, video.duration);
      const seek = seekTarget(video.currentTime, from, to);
      if (seek !== null) video.currentTime = seek;
      const watch = () => {
        if (video.currentTime < to - END_SLACK) {
          frame = requestAnimationFrame(watch);
          return;
        }
        video.pause();
        const rest = restAt(video.currentTime, to);
        if (rest !== null) video.currentTime = rest;
      };
      void Promise.resolve(video.play())
        .then(() => {
          if (!cancelled) frame = requestAnimationFrame(watch);
        })
        .catch((error: unknown) => {
          // Low power mode or a blocked autoplay: the poster or the current frame stays.
          if (!cancelled) log.warn('video playback refused', error);
        });
    };

    if (video.readyState >= 1) run();
    else {
      video.addEventListener('loadedmetadata', run, { once: true });
      video.preload = 'auto';
      video.load();
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      video.removeEventListener('loadedmetadata', run);
      video.pause();
    };
  }, [ref, step, count, active]);
}
