/**
 * The slice as a BufferGeometry: two flat cut faces (material 0, planar UVs so the painted spiral
 * lands on them) joined by a rounded, slightly uneven dough wall (material 1). Built by hand instead
 * of ExtrudeGeometry to keep the vertex count low and the edge irregular.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { rng } from './rng';
import { HALF_HEIGHT, HALF_WIDTH, outlinePoints } from './spiral';

/** Thickness of the slice. */
export const THICKNESS = 0.92;
/** Planar UVs cover this half size, a little more than the oval, so the rough edge stays inside. */
export const UV_HALF_WIDTH = HALF_WIDTH * 1.04;
/** See {@link UV_HALF_WIDTH}. */
export const UV_HALF_HEIGHT = HALF_HEIGHT * 1.04;

const SEGMENTS = 144;

/** Rings of the wall from the front face to the back: [scale of the outline, z as part of thickness]. */
const RINGS: [number, number][] = [
  [0.972, 0.5],
  [0.992, 0.47],
  [1.004, 0.4],
  [1.014, 0.22],
  [1.018, 0],
  [1.014, -0.22],
  [1.004, -0.4],
  [0.992, -0.47],
  [0.972, -0.5],
];

/** Builds the slice. The same seed always gives the same mesh. */
export function buildSliceGeometry(seed = 3): BufferGeometry {
  const random = rng(seed);
  const outline = outlinePoints(SEGMENTS);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const push = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const planar = (x: number, y: number, z: number) =>
    push(x, y, z, x / (2 * UV_HALF_WIDTH) + 0.5, y / (2 * UV_HALF_HEIGHT) + 0.5);

  for (const side of [1, -1]) {
    const z = (side * THICKNESS) / 2;
    const centre = planar(0, 0, z);
    const first = positions.length / 3;
    for (const p of outline) planar(p.x * RINGS[0]![0], p.y * RINGS[0]![0], z);
    for (let i = 0; i < SEGMENTS; i++) {
      const a = first + i;
      const b = first + ((i + 1) % SEGMENTS);
      indices.push(centre, side > 0 ? a : b, side > 0 ? b : a);
    }
  }
  const faceIndices = indices.length;

  // The wall repeats its first column at the end, so its texture has no seam jump.
  const wallStart = positions.length / 3;
  const columns = SEGMENTS + 1;
  RINGS.forEach(([scale, zPart], ring) => {
    const edge = ring === 0 || ring === RINGS.length - 1;
    const rough = outline.map(() => (edge ? 0 : (random() - 0.5) * 0.016));
    for (let i = 0; i < columns; i++) {
      const p = outline[i % SEGMENTS]!;
      const f = scale + rough[i % SEGMENTS]!;
      push(p.x * f, p.y * f, zPart * THICKNESS, i / SEGMENTS, ring / (RINGS.length - 1));
    }
  });
  for (let r = 0; r < RINGS.length - 1; r++) {
    for (let i = 0; i < SEGMENTS; i++) {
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
