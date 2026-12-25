/** R5: the shape of the slice: an elongated oval with a 3 to 4 turn spiral, slightly hand-made. */
import { describe, expect, it } from 'vitest';
import { countTurns, HALF_HEIGHT, HALF_WIDTH, outlinePoints, spiralPoints } from './spiral';

describe('outlinePoints', () => {
  it('is an elongated oval', () => {
    const pts = outlinePoints(128);
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    expect(w / h).toBeGreaterThan(2.2);
    expect(w / h).toBeLessThan(3.2);
  });

  it('has a slightly irregular edge that stays within 5% and repeats for the same seed', () => {
    const smooth = outlinePoints(128, 7, 0);
    const rough = outlinePoints(128, 7);
    expect(rough).toEqual(outlinePoints(128, 7));
    const offs = rough.map((p, i) => Math.hypot(p.x - smooth[i]!.x, p.y - smooth[i]!.y));
    expect(Math.max(...offs)).toBeGreaterThan(0.005);
    expect(Math.max(...offs)).toBeLessThan(0.05 * HALF_HEIGHT * 2);
  });
});

describe('spiralPoints', () => {
  it('makes between 3 and 4 turns', () => {
    const turns = countTurns(spiralPoints(600));
    expect(turns).toBeGreaterThanOrEqual(3);
    expect(turns).toBeLessThanOrEqual(4);
  });

  it('stays inside the oval and winds towards the middle', () => {
    const pts = spiralPoints(600);
    for (const p of pts) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(HALF_WIDTH);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(HALF_HEIGHT);
    }
    const last = pts.at(-1)!;
    expect(Math.abs(last.y)).toBeLessThan(HALF_HEIGHT * 0.3);
  });
});

describe('the hand-made likeness', () => {
  it('is flatter underneath than on top, as the slices in the photographs are', () => {
    const pts = outlinePoints(256, 11, 0);
    const top = Math.max(...pts.map((p) => p.y));
    const bottom = -Math.min(...pts.map((p) => p.y));
    expect(bottom).toBeLessThan(top * 0.95);
  });

  it('has cream bands of uneven width', () => {
    const pts = spiralPoints(1200);
    const crossings: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      if (a.y > 0 && a.x > 0 !== b.x > 0) crossings.push(b.y);
    }
    const bands = crossings.slice(1).map((y, i) => crossings[i]! - y);
    expect(bands.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...bands)).toBeGreaterThan(0.14);
    expect(Math.max(...bands) / Math.min(...bands)).toBeGreaterThan(1.15);
  });
});
