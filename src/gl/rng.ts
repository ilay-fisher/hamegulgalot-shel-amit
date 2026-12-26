/**
 * Seeded random numbers (mulberry32), so the hand-made irregularity of the slice and the crumbs is
 * the same on every visit and in every test. Same generator as the portfolio's hero `logic/rng.ts`.
 */

/** A function returning numbers in [0, 1), deterministic for a seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
