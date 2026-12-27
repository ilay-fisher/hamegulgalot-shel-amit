/** D39: the outline traced from the owner's slice: long, lopsided, one side flatter than the other. */
import { describe, expect, it } from 'vitest';
import { HALF_HEIGHT, HALF_WIDTH, OUTLINE, UV_HALF_HEIGHT, UV_HALF_WIDTH } from './rollOutline';

const xs = OUTLINE.map(([x]) => x);
const ys = OUTLINE.map(([, y]) => y);
/** Height of the outline above and below its middle line, at `x`. */
const reach = (x: number) => {
  const hits: number[] = [];
  OUTLINE.forEach(([x1, y1], i) => {
    const [x2, y2] = OUTLINE[(i + 1) % OUTLINE.length]!;
    if (x1 > x !== x2 > x) hits.push(y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
  });
  return { top: Math.max(...hits), bottom: Math.min(...hits) };
};

describe('the traced outline', () => {
  it('lies with its long axis horizontal, three to four times as long as it is high', () => {
    const length = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    expect(length).toBeCloseTo(HALF_WIDTH * 2, 1);
    expect(height).toBeCloseTo(HALF_HEIGHT * 2, 1);
    expect(length / height).toBeGreaterThan(3);
    expect(length / height).toBeLessThan(4.2);
  });

  it('rests on a flatter side: the underside bulges less than the top', () => {
    // How far each side bulges beyond the straight line between its points near the two ends.
    const at = [-0.6, 0, 0.6].map((f) => reach(f * HALF_WIDTH));
    const bulge = (side: 'top' | 'bottom') => Math.abs(at[1]![side] - (at[0]![side] + at[2]![side]) / 2);
    expect(bulge('bottom')).toBeLessThan(bulge('top'));
  });

  it('is counter-clockwise, evenly sampled and inside the face texture', () => {
    let area = 0;
    const steps = OUTLINE.map(([x, y], i) => {
      const [nx, ny] = OUTLINE[(i + 1) % OUTLINE.length]!;
      area += x * ny - nx * y;
      return Math.hypot(nx - x, ny - y);
    });
    expect(area).toBeGreaterThan(0);
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.6);
    expect(UV_HALF_WIDTH).toBeGreaterThan(HALF_WIDTH);
    expect(UV_HALF_HEIGHT).toBeGreaterThan(HALF_HEIGHT);
  });
});
