/** R5: the slice mesh: two cut faces and a rounded dough wall, within a vertex budget. */
import { describe, expect, it } from 'vitest';
import { buildSliceGeometry, THICKNESS } from './sliceGeometry';

describe('buildSliceGeometry', () => {
  const geo = buildSliceGeometry(3);

  it('stays within the vertex budget', () => {
    const n = geo.getAttribute('position').count;
    expect(n).toBeGreaterThan(300);
    expect(n).toBeLessThan(8000);
  });

  it('has a group for the cut faces and one for the dough wall', () => {
    expect(new Set(geo.groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1]));
  });

  it('has some thickness, finite positions and uvs inside the texture', () => {
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    expect(box.max.z - box.min.z).toBeGreaterThan(THICKNESS * 0.9);
    expect([...geo.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    const uv = [...geo.getAttribute('uv').array];
    expect(Math.min(...uv)).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...uv)).toBeLessThanOrEqual(1.01);
  });
});

describe('a chunky slice', () => {
  it('is at least three fifths as thick as it is tall', () => {
    expect(THICKNESS).toBeGreaterThanOrEqual(1.2);
  });
});
