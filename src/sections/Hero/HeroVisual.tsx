/**
 * The hero's picture (DECISIONS D2, D18, D19): the WebGL roll, or the still of one box under reduced
 * motion, without WebGL2 and whenever the scene fails to load, start, link or keep its context. The scene is a lazy chunk, asked for only after
 * the largest paint (D30); this component links it
 * to the scroll and owns the pause button, which appears with the drawn slice. The box has the same
 * size in every state and rests quietly while the scene loads, so nothing shifts or swaps.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Photo } from '../../components/Photo/Photo';
import { copy } from '../../content/copy';
import type { RollScene } from '../../gl/rollScene';
import { isWebGLAvailable } from '../../gl/stageLogic';
import { pickLoudSlot } from '../../lib/arbiter';
import { gsap } from '../../lib/gsap';
import { afterLargestPaint, lazyModule } from '../../lib/lazyModule';
import { createLogger } from '../../lib/logger';
import { usePrefersReducedMotion } from '../../lib/motion';
import { decideHeroMode, type HeroFailure } from './heroMode';

const log = createLogger('hero');

const loadScene = lazyModule('roll scene', () => import('../../gl/rollScene'));

/** When the slice starts, counted from mount: after the headline has begun to rise. */
const ENTER_AFTER_MS = 260;

/** The roll, or the still picture. */
export function HeroVisual() {
  const reduced = usePrefersReducedMotion();
  const webgl2 = useMemo(() => !reduced && isWebGLAvailable(), [reduced]);
  const [failure, setFailure] = useState<HeroFailure | null>(null);
  const [scene, setScene] = useState<RollScene | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { mode, reason } = decideHeroMode({ reducedMotion: reduced, webgl2, failure });

  useEffect(() => {
    if (mode === 'scene') return;
    if (reason === 'reduced-motion') log.info(`showing the still: ${reason}`);
    else log.warn(`showing the still: ${reason}`);
  }, [mode, reason]);

  useEffect(() => {
    if (mode !== 'scene') return;
    let cancelled = false;
    let created: RollScene | null = null;
    const mounted = performance.now();
    const start = async ({ createRollScene }: Awaited<ReturnType<typeof loadScene>>) => {
        if (cancelled || !box.current) return;
        const made = await createRollScene({
          container: box.current,
          enterDelayMs: Math.max(0, ENTER_AFTER_MS - (performance.now() - mounted)),
          isCancelled: () => cancelled,
          onFirstFrame: () => setDrawn(true),
          onContextLost: () => setFailure('context-lost'),
          onShaderError: () => setFailure('shader-failed'),
        });
        if (cancelled) made?.dispose();
        else if (made) setScene((created = made));
        // A reason already reported by a callback stays.
        else setFailure((reported) => reported ?? 'context-failed');
    };
    const stopWaiting = afterLargestPaint(() => {
      loadScene().then(
        (module) =>
          start(module).catch((error: unknown) => {
            log.warn('the scene could not start', error);
            if (!cancelled) setFailure('start-failed');
          }),
        () => {
          if (!cancelled) setFailure('load-error');
        },
      );
    });
    return () => {
      cancelled = true;
      stopWaiting();
      created?.dispose();
      setScene(null);
      setDrawn(false);
    };
  }, [mode]);

  // Scroll turns the slice and spreads the crumbs, over the stretch in which the visual is still
  // mostly on screen: from the top of the page until half of it has left. No pinning.
  useEffect(() => {
    const visual = box.current;
    if (!scene || !visual) return;
    const proxy = { progress: 0 };
    const tween = gsap.to(proxy, {
      progress: 1,
      ease: 'none',
      scrollTrigger: { trigger: visual, start: 0, end: 'center top', scrub: true },
      onUpdate: () => scene.setScroll(proxy.progress),
    });
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [scene]);

  // The idle motion is the loud one: it plays only while it holds the slot and is not paused.
  useEffect(() => {
    if (!scene) return;
    const slot = pickLoudSlot([
      { id: 'hero-roll', wantsToPlay: !paused, inView: true, distanceToViewportCentre: 0, userDriven: false },
    ]);
    scene.setIdle(slot === 'hero-roll');
  }, [scene, paused]);

  const state = mode === 'still' ? 'still' : drawn ? 'scene' : 'loading';

  return (
    <div ref={box} className="hero__media hero-visual" data-hero-visual={state}>
      {mode === 'still' ? (
        <Photo id="box-top" priority sizes="(max-width: 1023px) 100vw, 640px" />
      ) : (
        scene &&
        drawn && (
          <button
            type="button"
            className="hero-visual__toggle"
            aria-label={paused ? copy.hero.motionPlay : copy.hero.motionPause}
            onClick={() => setPaused((p) => !p)}
          >
            {/* Media controls keep their direction in right-to-left pages. */}
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
              {paused ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M4 3h2.8v10H4zM9.2 3H12v10H9.2z" />}
            </svg>
          </button>
        )
      )}
    </div>
  );
}
