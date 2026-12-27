/**
 * The crumbs that fly around the slice: where each one is at a given moment of the idle clock and of
 * the scroll, as pure math. They orbit on ellipses outside the cut face; the few that pass closer are
 * kept behind the slice, so the spiral is never covered. Drawing is in `rollScene.ts`.
 */
import { rng } from './rng';
import { HALF_HEIGHT, HALF_WIDTH } from './rollOutline';

/** Largest distance of a resting crumb, measured in oval radii. */
export const MAX_RADIUS = 2.1;

/** One crumb. */
export interface Crumb {
  angle: number;
  /** Distance outside the oval edge, in scene units (negative: behind the slice, inside its shape). */
  gap: number;
  z: number;
  size: number;
  cream: boolean;
  phase: number;
  /** Orbit speed in radians per second. */
  speed: number;
}

/** How many crumbs to draw for a viewport width (fewer on phones). */
export function crumbCount(viewportWidth: number): number {
  if (viewportWidth < 600) return 46;
  if (viewportWidth < 1024) return 70;
  return 110;
}

/** Places `count` crumbs. The same seed always gives the same cloud. */
export function layoutCrumbs(count: number, seed = 41): Crumb[] {
  const random = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const behind = i % 6 === 5;
    const cream = i % 9 === 4;
    const big = !cream && i % 13 === 0;
    return {
      angle: (i / count) * Math.PI * 2 + random() * 0.5,
      // Most crumbs hug the roll; a few stray further out.
      gap: behind ? -0.35 + random() * 0.3 : 0.1 + random() ** 2.4 * 0.72,
      z: behind ? -1.6 + random() * 0.5 : (random() - 0.5) * 1.6,
      size: big ? 0.08 + random() * 0.035 : 0.028 + random() ** 2 * 0.032,
      cream,
      phase: random() * Math.PI * 2,
      speed: 0.045 + random() * 0.07,
    };
  });
}

/**
 * Position of a crumb. `time` is the idle clock in seconds (frozen while paused), `progress` the
 * scroll progress through the hero (0 to 1; negative pulls the cloud in during the entrance).
 */
export function crumbPosition(c: Crumb, time: number, progress: number): { x: number; y: number; z: number } {
  const angle = c.angle + time * c.speed;
  const drift = 0.05 * Math.sin(time * 0.9 + c.phase);
  const spread = c.gap < 0 ? 0.25 * progress : (c.gap * 0.9 + 0.25) * progress;
  const gap = c.gap + drift + spread;
  return {
    // Narrower at the ends than above and below, so the cloud stays inside the canvas.
    x: Math.cos(angle) * (HALF_WIDTH + gap * 0.65),
    y: Math.sin(angle) * (HALF_HEIGHT + gap),
    z: c.z + 0.14 * Math.sin(time * 0.6 + c.phase * 2),
  };
}
