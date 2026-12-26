/**
 * The shape of one slice, as pure 2D math: the elongated oval outline (flatter and shallower
 * underneath, like the slices in the photographs) and the dough spiral seen on the cut face. Layers keep a
 * constant thickness, as a rolled sheet does, so each turn is inset by the same distance instead of
 * being scaled down. No three.js and no DOM here.
 */
import { rng } from './rng';

/** Half length of the oval, in scene units. */
export const HALF_WIDTH = 2.6;
/** Half height of the oval, in scene units. */
export const HALF_HEIGHT = 1;
/** Turns of the dough spiral on the cut face (R5 asks for 3 to 4). */
export const TURNS = 3.05;

/** A point on the cut face. */
export interface Point {
  x: number;
  y: number;
}

/** How far the first and the last point of the spiral are inset from the outline. */
const INSET_START = 0.06;
const INSET_END = 0.74;
/** The extra curl of the innermost end, as a share of the path and a depth. */
const HOOK_SHARE = 0.1;
const HOOK_DEPTH = 0.14;
/** Extra inset along the long axis: the ends of a real roll hold a little more cream. */
const END_FACTOR = 1.45;
/** Depth of the underside against the top: a slice rests on its flat side. */
const BOTTOM = 0.9;
/** How far hand rolling moves the sheet in or out, which makes the cream bands uneven. */
const BAND_WOBBLE = 0.08;

const superellipse = (angle: number, a: number, b: number): Point => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const n = s >= 0 ? 2.3 : 3.5;
  return {
    x: a * Math.sign(c) * Math.abs(c) ** (2 / n),
    y: b * (s >= 0 ? 1 : BOTTOM) * Math.sign(s) * Math.abs(s) ** (2 / n),
  };
};

/** Smooth wobble around a circle, in about [-1, 1], periodic in `angle`. */
function wobble(seed: number): (angle: number) => number {
  const random = rng(seed);
  const waves = [2, 3, 5, 9, 17].map((k, i) => ({ k, phase: random() * Math.PI * 2, amp: 1 / (i + 1.5) }));
  const total = waves.reduce((n, w) => n + w.amp, 0);
  return (angle) => waves.reduce((n, w) => n + w.amp * Math.sin(w.k * angle + w.phase), 0) / total;
}

/**
 * `count` points around the outline, counter-clockwise from the right end. `roughness` is the
 * relative size of the hand-made irregularity (0 gives the exact oval).
 */
export function outlinePoints(count: number, seed = 11, roughness = 0.026): Point[] {
  const noise = wobble(seed);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const p = superellipse(angle, HALF_WIDTH, HALF_HEIGHT);
    const f = 1 + roughness * noise(angle);
    return { x: p.x * f, y: p.y * f };
  });
}

/** The centre line of the dough spiral, from the rim inwards, ending in a small hook. */
export function spiralPoints(count: number, seed = 23): Point[] {
  const noise = wobble(seed);
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const angle = t * TURNS * Math.PI * 2;
    const hook = HOOK_DEPTH * Math.max(0, (t - (1 - HOOK_SHARE)) / HOOK_SHARE) ** 2;
    const inset = INSET_START + (INSET_END - INSET_START) * t + BAND_WOBBLE * noise(angle * 0.73) * Math.min(1, t * 4) + hook;
    return superellipse(angle, HALF_WIDTH - inset * END_FACTOR, HALF_HEIGHT - inset);
  });
}

/** Number of full turns a path makes around the centre. */
export function countTurns(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    total += Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  }
  return Math.abs(total) / (Math.PI * 2);
}
