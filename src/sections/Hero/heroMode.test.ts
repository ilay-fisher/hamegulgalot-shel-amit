/** R5 fallback: when the hero shows the scene and when it shows the still picture, and why. */
import { describe, expect, it } from 'vitest';
import { decideHeroMode } from './heroMode';

const ok = { reducedMotion: false, webgl2: true, failure: null } as const;

describe('decideHeroMode', () => {
  it('shows the scene when WebGL2 works and motion is welcome', () => {
    expect(decideHeroMode(ok)).toEqual({ mode: 'scene', reason: 'ok' });
  });

  it.each([
    [{ ...ok, reducedMotion: true }, 'reduced-motion'],
    [{ ...ok, webgl2: false }, 'no-webgl2'],
    [{ ...ok, failure: 'context-failed' as const }, 'context-failed'],
    [{ ...ok, failure: 'context-lost' as const }, 'context-lost'],
    [{ ...ok, failure: 'load-error' as const }, 'load-error'],
  ])('shows the still (%#)', (input, reason) => {
    expect(decideHeroMode(input)).toEqual({ mode: 'still', reason });
  });
});
