/**
 * Scene or still picture, and why (R5). Pure, so every fallback path is unit tested. Modelled on the
 * portfolio's hero `logic/mode.ts`.
 */

/**
 * How long the scene may take to get ready, its chunk and pictures included, before the still is
 * shown instead. Together they are under 200 kB, so a phone on 10 kB a second is still in time;
 * beyond this a visitor has long been looking at an empty stage.
 */
export const SCENE_TIME_LIMIT_MS = 20_000;

/** Why the scene could not run after it was chosen. */
export type HeroFailure =
  | 'load-error'
  | 'start-failed'
  | 'shader-failed'
  | 'context-failed'
  | 'context-lost'
  | 'timed-out';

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
