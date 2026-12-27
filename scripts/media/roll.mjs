// The 3D roll of the hero, taken from the owner's photographs (DECISIONS D39). Nothing is drawn or
// generated; every pixel comes from a photo and is only turned, toned and repeated:
//  - face: the held slice of photo-01, turned so its long axis is horizontal with its flatter side
//    down, the light evened out, and dough carried past the traced outline so no background shows;
//  - crust: the standing slice beside the coffee (photo-09), pieced together into a strip that wraps
//    around without a seam;
//  - outline: the traced outline of the same slice, written as src/gl/rollOutline.ts.
// Free of randomness but for a seeded choice of crust pieces.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { OUTLINES } from './outlines.mjs';

const FACE_FROM = 'photo-01.jpeg';
const CRUST_FROM = 'photo-09.jpeg';
/** Dough of the standing slice, clear of its edges and of the face seen at its side. */
const CRUST_PATCH = { left: 112, top: 562, width: 72, height: 184 };
/** Width of the face texture: about the slice's own length in the photo, so nothing is invented. */
const FACE_WIDTH = 768;
/** The crust strip: once around the slice (width) and across its thickness (height). */
const STRIP = { width: 1024, height: 128, step: 128, overlap: 40 };
/** The patch is scaled a little taller than the strip, so that pieces can be taken at several heights. */
const PATCH_HEIGHT = 156;
/** The tones the photographs on the page have: ivory cream and near black-brown dough. */
const CREAM = [236, 216, 178];
const DOUGH = [44, 26, 21];
const CRUST = [46, 29, 23];
/** Length of the slice in scene units. */
const LENGTH = 5.2;
/** Points of the outline handed to the mesh. */
const POINTS = 168;

const clamp = (v, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, v));
const smooth = (v, from, to) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const luma = (r, g, b) => 0.21 * r + 0.72 * g + 0.07 * b;

/** Dense points along the closed Catmull-Rom curve through `points` (the curve the masks use). */
function curve(points, per = 8) {
  const at = (i) => points[(i + points.length) % points.length];
  return points.flatMap((p1, i) => {
    const [p0, p2, p3] = [at(i - 1), at(i + 1), at(i + 2)];
    const c1 = p1.map((v, k) => v + (p2[k] - p0[k]) / 6);
    const c2 = p2.map((v, k) => v - (p3[k] - p1[k]) / 6);
    return Array.from({ length: per }, (_, j) => {
      const t = j / per;
      const u = 1 - t;
      return [0, 1].map((k) => u * u * u * p1[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * p2[k]);
    });
  });
}

/** `count` points at equal arc length around a closed polygon. */
function resample(points, count) {
  const next = (i) => points[(i + 1) % points.length];
  const lengths = points.map((p, i) => Math.hypot(next(i)[0] - p[0], next(i)[1] - p[1]));
  const each = lengths.reduce((n, v) => n + v, 0) / count;
  const out = [];
  let i = 0;
  let passed = 0;
  for (let n = 0; n < count; n++) {
    while (passed + lengths[i] < n * each) passed += lengths[i++];
    const t = (n * each - passed) / lengths[i];
    out.push([0, 1].map((k) => points[i][k] + (next(i)[k] - points[i][k]) * t));
  }
  return out;
}

/** The angle of the long axis of a filled polygon, from its second moments of area. */
function longAxis(points) {
  let [area, sx, sy, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    const c = x1 * y2 - x2 * y1;
    area += c / 2;
    sx += ((x1 + x2) * c) / 6;
    sy += ((y1 + y2) * c) / 6;
    xx += ((x1 * x1 + x1 * x2 + x2 * x2) * c) / 12;
    yy += ((y1 * y1 + y1 * y2 + y2 * y2) * c) / 12;
    xy += ((x1 * (2 * y1 + y2) + x2 * (y1 + 2 * y2)) * c) / 24;
  });
  const [cx, cy] = [sx / area, sy / area];
  return 0.5 * Math.atan2(2 * (xy / area - cx * cy), xx / area - cx * cx - (yy / area - cy * cy));
}

const turned = (points, angle) =>
  points.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);

const bounds = (points) => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** How far the lower (positive y, on screen) and the upper side bulge beyond a straight line. */
function bulges(points) {
  const b = bounds(points);
  const at = (f) => {
    const x = b.left + (b.right - b.left) * f;
    const ys = [];
    points.forEach(([x1, y1], i) => {
      const [x2, y2] = points[(i + 1) % points.length];
      if (x1 > x !== x2 > x) ys.push(y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
    });
    return [Math.min(...ys), Math.max(...ys)];
  };
  const [a, m, c] = [at(0.2), at(0.5), at(0.8)];
  return { upper: Math.abs(m[0] - (a[0] + c[0]) / 2), lower: Math.abs(m[1] - (a[1] + c[1]) / 2) };
}

/** The angle that lays the slice flat, long axis horizontal, flatter side down. */
function upright(points) {
  const angle = -longAxis(points);
  const { upper, lower } = bulges(turned(points, angle));
  return lower <= upper ? angle : angle + Math.PI;
}

/** Signed distance to a closed polygon, positive inside. */
function distance(points, x, y) {
  let best = Infinity;
  let inside = false;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)) inside = !inside;
    const [dx, dy] = [x2 - x1, y2 - y1];
    const t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, (x - x1 - dx * t) ** 2 + (y - y1 - dy * t) ** 2);
  }
  return inside ? Math.sqrt(best) : -Math.sqrt(best);
}

/** A wide Gaussian blur of one float channel, as three box blurs. */
function blur(values, width, height, radius) {
  const pass = (from, step, count, lines, stride) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const at = (i) => from[line * stride + clamp(i, 0, count - 1) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < count; i++) {
        to[line * stride + i * step] = sum / (2 * radius + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return to;
  };
  let out = values;
  for (let n = 0; n < 3; n++) out = pass(pass(out, 1, width, height, width), width, height, width, 1);
  return out;
}

/** The mean colour around each pixel of those the weight picks. */
function local(rgb, weight, width, height, radius) {
  const total = blur(Float32Array.from(weight), width, height, radius);
  return [0, 1, 2].map((c) => {
    const sum = blur(Float32Array.from(weight, (w, i) => w * rgb[i * 3 + c]), width, height, radius);
    return sum.map((v, i) => v / Math.max(total[i], 1e-4));
  });
}

const rawOf = (file) => sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
const image = (data, width, height) => sharp(Buffer.from(data), { raw: { width, height, channels: 3 } });

/** Bilinear sample of a raw RGB picture. */
function sample({ data, info }, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const [fx, fy] = [x - x0, y - y0];
  const at = (i, j, c) => data[(clamp(j, 0, info.height - 1) * info.width + clamp(i, 0, info.width - 1)) * 3 + c];
  return [0, 1, 2].map(
    (c) =>
      (at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx) * (1 - fy) +
      (at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx) * fy,
  );
}

/** The crust: the patch laid on its side, its shading removed and its tone set. */
async function crustPatch(photos) {
  const { left, top, width, height } = CRUST_PATCH;
  const cut = await sharp(join(photos, CRUST_FROM)).rotate().extract({ left, top, width, height }).toBuffer();
  // Its long side runs around the slice and its width, across the thickness, covers the strip's height.
  const { data, info } = await sharp(cut)
    .rotate(90)
    .resize({ height: PATCH_HEIGHT, kernel: 'lanczos3' })
    .sharpen({ sigma: 0.9, m1: 0.4, m2: 1.2 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const count = info.width * info.height;
  const shade = local(data, new Array(count).fill(1), info.width, info.height, 9);
  const out = Buffer.alloc(count * 3);
  for (let i = 0; i < count; i++) {
    // Speckle as photographed, but no crumb so bright that the eye finds it again further round.
    for (let c = 0; c < 3; c++) out[i * 3 + c] = clamp(CRUST[c] + 16 * Math.tanh((data[i * 3 + c] - shade[c][i]) / 12));
  }
  return { data: out, width: info.width, height: info.height };
}

/** A seeded generator (mulberry32), for the choice of pieces. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Lays pieces of the patch side by side, around the strip and back to its start. Neighbours overlap
 * and are joined along the line where they differ least; each piece is the best of many tries, and
 * some are turned half round, so no repeat shows.
 */
function strip(patch) {
  const { width, height, step, overlap } = STRIP;
  const piece = step + overlap;
  const out = new Float32Array(width * height * 3);
  const filled = new Uint8Array(width * height);
  const random = seeded(41);
  const used = [];
  const read = (p, x, y, c) => {
    // A half turn, never a mirror: mirrored neighbours read as a pattern.
    const px = p.turn ? p.x + piece - 1 - x : p.x + x;
    const py = p.y + (p.turn ? height - 1 - y : y);
    return patch.data[(py * patch.width + px) * 3 + c];
  };
  for (let n = 0; n < width / step; n++) {
    let best = null;
    for (let tries = 0; tries < 60; tries++) {
      const p = {
        x: Math.floor(random() * (patch.width - piece)),
        y: Math.floor(random() * (patch.height - height)),
        turn: random() < 0.5,
      };
      let error = 0;
      for (let x = 0; x < piece; x++) {
        for (let y = 0; y < height; y += 2) {
          const i = y * width + ((n * step + x) % width);
          if (filled[i]) error += Math.abs(out[i * 3] - read(p, x, y, 0));
        }
      }
      // A place already used counts against a try, so no crumb comes round again soon.
      for (const q of used) {
        const same = Math.max(0, piece - Math.abs(q.x - p.x)) * Math.max(0, height - 4 * Math.abs(q.y - p.y));
        error += (same / piece) * (q.turn === p.turn ? 30 : 8);
      }
      if (!best || error < best.error) best = { ...p, error };
    }
    used.push(best);
    // For each side that meets an earlier piece, the cheapest path from top to bottom.
    const seam = (from) => {
      const cost = [];
      for (let y = 0; y < height; y++) {
        cost.push(
          Array.from({ length: overlap }, (_, k) => {
            const i = y * width + ((n * step + from + k) % width);
            const d = [0, 1, 2].reduce((s, c) => s + Math.abs(out[i * 3 + c] - read(best, from + k, y, c)), 0);
            const above = y ? Math.min(...[k - 1, k, k + 1].filter((j) => cost[y - 1][j] !== undefined).map((j) => cost[y - 1][j])) : 0;
            // Kept off both ends, so that nothing is mixed at the very edge of the overlap.
            return k < 2 || k > overlap - 3 ? Infinity : d + above;
          }),
        );
      }
      const path = new Array(height);
      let k = cost[height - 1].indexOf(Math.min(...cost[height - 1]));
      for (let y = height - 1; y >= 0; y--) {
        path[y] = k;
        if (y) k = [k - 1, k, k + 1].filter((j) => cost[y - 1][j] !== undefined).reduce((a, j) => (cost[y - 1][j] < cost[y - 1][a] ? j : a), k);
      }
      return path;
    };
    const head = n ? seam(0) : null;
    const tail = n === width / step - 1 ? seam(step) : null;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < piece; x++) {
        const i = y * width + ((n * step + x) % width);
        let t = 1;
        if (filled[i] && head && x < overlap) t = smooth(x - head[y], -2, 2);
        else if (filled[i] && tail && x >= step) t = 1 - smooth(x - step - tail[y], -2, 2);
        for (let c = 0; c < 3; c++) out[i * 3 + c] += (read(best, x, y, c) - out[i * 3 + c]) * t;
        filled[i] = 1;
      }
    }
  }
  return Buffer.from(Uint8Array.from(out, Math.round));
}

/** The cut face, its outline in texture pixels, and the pixels of the slice's length. */
async function face(photos, crust) {
  const traced = curve(OUTLINES.slice.product[0]);
  const angle = upright(traced);
  const flat = turned(traced, angle);
  const box = bounds(flat);
  const length = box.right - box.left;
  const margin = length * 0.02;
  const scale = FACE_WIDTH / (length + 2 * margin);
  const width = FACE_WIDTH;
  const height = Math.round((box.bottom - box.top + 2 * margin) * scale);
  const middle = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const outline = flat.map(([x, y]) => [(x - middle[0]) * scale + width / 2, (y - middle[1]) * scale + height / 2]);

  const source = await rawOf(join(photos, FACE_FROM));
  const count = width * height;
  const rgb = new Float32Array(count * 3);
  const depth = new Float32Array(count);
  const [cos, sin] = [Math.cos(-angle), Math.sin(-angle)];
  for (let i = 0; i < count; i++) {
    const x = i % width;
    const y = (i - x) / width;
    const fx = (x + 0.5 - width / 2) / scale + middle[0];
    const fy = (y + 0.5 - height / 2) / scale + middle[1];
    rgb.set(sample(source, fx * cos - fy * sin, fx * sin + fy * cos), i * 3);
    depth[i] = distance(outline, x + 0.5, y + 0.5);
  }

  // Even light: the cream and the dough around each pixel are moved to their shared tones, which
  // takes out shading and shadow and keeps grain, holes and every smaller variation.
  const lights = Float32Array.from({ length: count }, (_, i) => luma(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]));
  const cream = local(rgb, Array.from(lights, (v, i) => (depth[i] > 4 && v > 145 ? 1 : 0)), width, height, 16);
  const dough = local(rgb, Array.from(lights, (v, i) => (depth[i] > 2 && v < 80 ? 1 : 0)), width, height, 16);
  const out = Buffer.alloc(count * 3);
  for (let i = 0; i < count; i++) {
    const lc = luma(cream[0][i], cream[1][i], cream[2][i]);
    const ld = luma(dough[0][i], dough[1][i], dough[2][i]);
    const t = clamp((lights[i] - ld) / Math.max(40, lc - ld), 0, 1);
    // Past the traced edge, and just inside it, the face is dough with the grain of the crust.
    const keep = smooth(depth[i], 3, 8);
    const x = i % width;
    const y = (i - x) / width;
    const grain = ((y % STRIP.height) * STRIP.width + x) * 3;
    for (let c = 0; c < 3; c++) {
      const even = rgb[i * 3 + c] + (DOUGH[c] - dough[c][i]) * (1 - t) + (CREAM[c] - cream[c][i]) * t;
      const bled = DOUGH[c] + (crust[grain + c] - CRUST[c]) * 0.7;
      out[i * 3 + c] = Math.round(clamp(bled + (even - bled) * keep));
    }
  }
  return { data: out, width, height, outline, pixels: length * scale };
}

/** The outline in scene units, y up and counter-clockwise, as a source module. */
function outlineModule({ outline, width, height, pixels }) {
  const unit = pixels / LENGTH;
  const points = resample(
    outline.map(([x, y]) => [(x - width / 2) / unit, (height / 2 - y) / unit]),
    POINTS,
  );
  // A light smoothing along the curve: the traced corners go, the shape stays.
  const soft = points.map((_, i) =>
    [0, 1].map((k) =>
      [1, 2, 3, 2, 1].reduce((sum, w, j) => sum + w * points[(i + j - 2 + POINTS) % POINTS][k], 0) / 9,
    ),
  );
  const area = soft.reduce((n, [x, y], i) => n + x * soft[(i + 1) % POINTS][1] - soft[(i + 1) % POINTS][0] * y, 0);
  if (area < 0) soft.reverse();
  const even = resample(soft, POINTS);
  const b = bounds(even);
  const n = (v) => Number(v.toFixed(4));
  const rows = even.map(([x, y]) => `  [${n(x)}, ${n(y)}],`).join('\n');
  return `/**
 * The outline of the owner's slice (photo-01), in scene units, counter-clockwise, long axis
 * horizontal and flatter side down. Written by scripts/media/roll.mjs (\`npm run media\`): do not edit.
 */

/** Points around the slice, at equal steps. */
export const OUTLINE: readonly (readonly [x: number, y: number])[] = [
${rows}
];
/** Half the length of the slice. */
export const HALF_WIDTH = ${n((b.right - b.left) / 2)};
/** Half its height. */
export const HALF_HEIGHT = ${n((b.bottom - b.top) / 2)};
/** Half the width the face texture covers. */
export const UV_HALF_WIDTH = ${n(width / 2 / unit)};
/** Half the height the face texture covers. */
export const UV_HALF_HEIGHT = ${n(height / 2 / unit)};
`;
}

/** Writes roll-face.webp and roll-crust.webp into `dir`, and the outline module to `module`. */
export async function roll(photos, dir, module) {
  const crust = strip(await crustPatch(photos));
  const cut = await face(photos, crust);
  // No metadata is carried over: sharp writes none unless asked.
  await image(cut.data, cut.width, cut.height)
    .sharpen({ sigma: 0.7, m1: 0.2, m2: 0.6 })
    .webp({ quality: 84, effort: 6 })
    .toFile(join(dir, 'roll-face.webp'));
  await image(crust, STRIP.width, STRIP.height)
    .webp({ quality: 80, effort: 6 })
    .toFile(join(dir, 'roll-crust.webp'));
  writeFileSync(module, outlineModule(cut));
}
