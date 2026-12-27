/** R5: crumbs float within a radius around the roll; fewer on small screens; never over the spiral. */
import { describe, expect, it } from 'vitest';
import { crumbCount, crumbPosition, layoutCrumbs, MAX_RADIUS } from './crumbs';
import { HALF_HEIGHT, HALF_WIDTH } from './rollOutline';

const radius = (p: { x: number; y: number }) => Math.hypot(p.x / HALF_WIDTH, p.y / HALF_HEIGHT);

describe('crumbCount', () => {
  it('scales down on small screens', () => {
    expect(crumbCount(360)).toBeLessThan(crumbCount(768));
    expect(crumbCount(768)).toBeLessThan(crumbCount(1440));
    expect(crumbCount(1440)).toBeLessThanOrEqual(140);
  });
});

describe('layoutCrumbs', () => {
  const crumbs = layoutCrumbs(64, 5);

  it('mixes dark and cream crumbs and repeats for a seed', () => {
    expect(crumbs).toHaveLength(64);
    expect(crumbs.some((c) => c.cream)).toBe(true);
    expect(crumbs.some((c) => !c.cream)).toBe(true);
    expect(layoutCrumbs(64, 5)).toEqual(crumbs);
  });

  it('keeps every crumb within the radius, at rest and while drifting', () => {
    for (const c of crumbs) {
      for (const t of [0, 3, 40]) expect(radius(crumbPosition(c, t, 0))).toBeLessThanOrEqual(MAX_RADIUS);
    }
  });

  it('never lets a crumb cross in front of the cut face', () => {
    for (const c of crumbs) {
      for (let t = 0; t < 120; t += 1.3) {
        const p = crumbPosition(c, t, 0);
        if (radius(p) < 1) expect(p.z).toBeLessThan(0);
      }
    }
  });

  it('spreads outwards with scroll progress', () => {
    for (const c of crumbs) {
      expect(radius(crumbPosition(c, 0, 1))).toBeGreaterThan(radius(crumbPosition(c, 0, 0)));
    }
  });
});

describe('crumbs that read as crumbs', () => {
  const crumbs = layoutCrumbs(110);

  it('are mostly dark, small, and denser close to the roll', () => {
    const share = (f: (c: (typeof crumbs)[number]) => boolean) => crumbs.filter(f).length / crumbs.length;
    expect(share((c) => c.cream)).toBeLessThanOrEqual(0.15);
    expect(share((c) => c.cream)).toBeGreaterThan(0);
    expect(share((c) => c.size < 0.06)).toBeGreaterThan(0.75);
    const front = crumbs.filter((c) => c.gap > 0);
    expect(front.filter((c) => c.gap < 0.4).length / front.length).toBeGreaterThan(0.65);
  });
});

describe('cream crumbs', () => {
  it('are only ever small, so none reads as a pale pebble', () => {
    const cream = layoutCrumbs(110).filter((c) => c.cream);
    expect(Math.max(...cream.map((c) => c.size))).toBeLessThan(0.06);
  });
});
