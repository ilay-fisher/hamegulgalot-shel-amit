/**
 * The slice as a BufferGeometry (DECISIONS D39): two flat cut faces in the traced outline of the
 * owner's slice (material 0, planar UVs so the photograph of the face lands on them) joined by a
 * rounded, slightly uneven wall of dough (material 1). The back face takes the same UVs, so it shows
 * the mirror image, as the other side of a cut does. Built by hand instead of ExtrudeGeometry to keep
 * the vertex count low and the edge irregular.
 */
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2, Vector3 } from 'three';
import { rng } from './rng';
import { OUTLINE, UV_HALF_HEIGHT, UV_HALF_WIDTH } from './rollOutline';

/** Thickness of the slice: a little under a fifth of its length, as on the plate beside the coffee. */
export const THICKNESS = 0.94;

/** How far the wall bulges beyond the cut face. */
const BULGE = 0.1;
/** Rings of the wall from the front face to the back: [share of the bulge, z as part of thickness]. */
const RINGS: [number, number][] = [
  [0, 0.5],
  [0.5, 0.47],
  [0.82, 0.4],
  [0.97, 0.28],
  [1, 0.1],
  [1, -0.1],
  [0.97, -0.28],
  [0.82, -0.4],
  [0.5, -0.47],
  [0, -0.5],
];
/** How uneven the dough is: the largest push of a point of the wall in or out. */
const ROUGHNESS = 0.014;

/** Builds the slice. The same seed always gives the same mesh. */
export function buildSliceGeometry(seed = 3): BufferGeometry {
  const random = rng(seed);
  const count = OUTLINE.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const push = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };

  const triangles = ShapeUtils.triangulateShape(
    OUTLINE.map(([x, y]) => new Vector2(x, y)),
    [],
  );
  for (const side of [1, -1]) {
    const first = positions.length / 3;
    for (const [x, y] of OUTLINE) {
      push(x, y, (side * THICKNESS) / 2, x / (2 * UV_HALF_WIDTH) + 0.5, y / (2 * UV_HALF_HEIGHT) + 0.5);
    }
    // The outline runs counter-clockwise, so the front keeps the order and the back turns it round.
    for (const [a, b, c] of triangles as [number, number, number][]) {
      indices.push(first + a, first + (side > 0 ? b : c), first + (side > 0 ? c : b));
    }
  }
  const faceIndices = indices.length;

  // Outward normals of the outline.
  const out = OUTLINE.map((_, i) => {
    const [ax, ay] = OUTLINE[(i + count - 1) % count]!;
    const [bx, by] = OUTLINE[(i + 1) % count]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [(by - ay) / length, (ax - bx) / length] as const;
  });
  // The wall repeats its first column at the end, so its texture has no seam jump.
  const wallStart = positions.length / 3;
  const columns = count + 1;
  RINGS.forEach(([share, zPart], ring) => {
    const edge = ring === 0 || ring === RINGS.length - 1;
    const rough = OUTLINE.map(() => (edge ? 0 : (random() - 0.5) * 2 * ROUGHNESS));
    for (let i = 0; i < columns; i++) {
      const [x, y] = OUTLINE[i % count]!;
      const [nx, ny] = out[i % count]!;
      const f = share * BULGE + rough[i % count]!;
      push(x + nx * f, y + ny * f, zPart * THICKNESS, i / count, ring / (RINGS.length - 1));
    }
  });
  for (let r = 0; r < RINGS.length - 1; r++) {
    for (let i = 0; i < count; i++) {
      const a = wallStart + r * columns + i;
      const b = a + columns;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.addGroup(0, faceIndices, 0);
  geometry.addGroup(faceIndices, indices.length - faceIndices, 1);
  geometry.computeVertexNormals();
  joinSeam(geometry, wallStart, columns, RINGS.length);
  return geometry;
}

/** Averages the normals of the doubled wall column, which would otherwise show as a crease. */
function joinSeam(geometry: BufferGeometry, start: number, columns: number, rings: number): void {
  const normals = geometry.getAttribute('normal');
  const a = new Vector3();
  const b = new Vector3();
  for (let r = 0; r < rings; r++) {
    const first = start + r * columns;
    const last = first + columns - 1;
    a.fromBufferAttribute(normals, first).add(b.fromBufferAttribute(normals, last)).normalize();
    normals.setXYZ(first, a.x, a.y, a.z);
    normals.setXYZ(last, a.x, a.y, a.z);
  }
}
