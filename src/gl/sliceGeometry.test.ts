/** R5, D39: the slice mesh: the traced cut face front and back, and a rounded dough wall. */
import { describe, expect, it } from 'vitest';
import { HALF_HEIGHT, HALF_WIDTH } from './rollOutline';
import { buildSliceGeometry, THICKNESS } from './sliceGeometry';

const geo = buildSliceGeometry(3);
const position = geo.getAttribute('position');
const normal = geo.getAttribute('normal');
const index = geo.getIndex()!;
const vertices = (material: number) => {
  const group = geo.groups.find((g) => g.materialIndex === material)!;
  return Array.from({ length: group.count }, (_, i) => index.getX(group.start + i));
};

describe('buildSliceGeometry', () => {
  it('stays within the vertex budget, with finite positions and uvs', () => {
    expect(position.count).toBeGreaterThan(300);
    expect(position.count).toBeLessThan(8000);
    expect([...position.array, ...geo.getAttribute('uv').array].every(Number.isFinite)).toBe(true);
  });

  it('is a slice and not a loaf: as thick as the slices in the photographs', () => {
    geo.computeBoundingBox();
    const depth = geo.boundingBox!.max.z - geo.boundingBox!.min.z;
    expect(depth).toBeCloseTo(THICKNESS, 1);
    // A fifth of the length, give or take.
    expect(THICKNESS / (HALF_WIDTH * 2)).toBeGreaterThan(0.16);
    expect(THICKNESS / (HALF_WIDTH * 2)).toBeLessThan(0.23);
    expect(THICKNESS).toBeLessThan(HALF_HEIGHT * 2);
  });

  it('has a cut face in front and behind, each looking outwards, with uvs inside the photo', () => {
    const face = vertices(0);
    const uv = geo.getAttribute('uv');
    for (const v of face) {
      expect(Math.sign(normal.getZ(v))).toBe(Math.sign(position.getZ(v)));
      expect(Math.abs(normal.getZ(v))).toBeGreaterThan(0.99);
      for (const c of [uv.getX(v), uv.getY(v)]) {
        expect(c).toBeGreaterThan(0);
        expect(c).toBeLessThan(1);
      }
    }
    expect(face.some((v) => position.getZ(v) > 0)).toBe(true);
    expect(face.some((v) => position.getZ(v) < 0)).toBe(true);
  });

  it('has a wall that bulges beyond the face, with normals turned outwards', () => {
    const wall = vertices(1);
    let out = 0;
    for (const v of wall) if (normal.getX(v) * position.getX(v) + normal.getY(v) * position.getY(v) > 0) out++;
    expect(out / wall.length).toBeGreaterThan(0.9);
    const widest = Math.max(...wall.map((v) => position.getX(v)));
    expect(widest).toBeGreaterThan(Math.max(...vertices(0).map((v) => position.getX(v))));
  });
});
