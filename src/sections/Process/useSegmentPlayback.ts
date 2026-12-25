/** Plays the making-of clip for step 2 (D22): the whole clip once, then it rests on its last frame. */
import { useEffect, type RefObject } from 'react';
import { createLogger } from '../../lib/logger';

const log = createLogger('process');

/**
 * While `active`, plays `ref` from the start; a new activation replays it. The clip does not loop and
 * is about 5 s long, so no pause control is needed (WCAG 2.2.2). The browser stops on the last frame.
 */
export function useSegmentPlayback(ref: RefObject<HTMLVideoElement | null>, active: boolean): void {
  useEffect(() => {
    const video = ref.current;
    if (!video || !active) return;
    let cancelled = false;
    const onEnded = () => log.debug('clip played');
    video.addEventListener('ended', onEnded);
    if (video.currentTime > 0) video.currentTime = 0;
    void Promise.resolve(video.play()).catch((error: unknown) => {
      // Low power mode or a blocked autoplay: the first frame stays.
      if (!cancelled) log.warn('video playback refused', error);
    });
    return () => {
      cancelled = true;
      video.removeEventListener('ended', onEnded);
      video.pause();
    };
  }, [ref, active]);
}
