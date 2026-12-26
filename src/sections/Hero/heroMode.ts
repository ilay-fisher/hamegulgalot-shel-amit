/**
 * Scene or still picture, and why (R5). Pure, so every fallback path is unit tested. Modelled on the
 * portfolio's hero `logic/mode.ts`.
 */

/** Why the scene could not run after it was chosen. */
export type HeroFailure = 'load-error' | 'start-failed' | 'shader-failed' | 'context-failed' | 'context-lost';

/** The decision and its reason, which is logged. */
export interface HeroMode {
  mode: 'scene' | 'still';
  reason: 'ok' | 'reduced-motion' | 'no-webgl2' | HeroFailure;
}

/** Reduced motion wins, then missing WebGL2, then a failure that happened on the way. */
export function decideHeroMode(input: {
  reducedMotion: boolean;
  webgl2: boolean;
  failure: HeroFailure | null;
}): HeroMode {
  if (input.reducedMotion) return { mode: 'still', reason: 'reduced-motion' };
  if (!input.webgl2) return { mode: 'still', reason: 'no-webgl2' };
  if (input.failure) return { mode: 'still', reason: input.failure };
  return { mode: 'scene', reason: 'ok' };
}
