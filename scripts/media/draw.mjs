// Turns outlines into one-byte-per-pixel masks: smooth filled curves, the rim of one roll, and the
// gaps a group of rolls closes around.
import sharp from 'sharp';

const round = (v) => Math.round(v * 10) / 10;

/** A closed Catmull-Rom curve through the points, as an SVG path. */
function curve(points) {
  const at = (i) => points[(i + points.length) % points.length];
  const segments = points.map((p1, i) => {
    const [p0, p2, p3] = [at(i - 1), at(i + 1), at(i + 2)];
    const c1 = p1.map((v, k) => round(v + (p2[k] - p0[k]) / 6));
    const c2 = p2.map((v, k) => round(v - (p3[k] - p1[k]) / 6));
    return `C${c1} ${c2} ${p2.map(round)}`;
  });
  return `M${points[0].map(round)}${segments.join('')}Z`;
}

/** The outlines filled white on black, softened by `blur`. */
export async function draw(outlines, [width, height], blur) {
  const body = outlines.map((points) => `<path d="${curve(points)}" fill="#fff"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().blur(blur).toColourspace('b-w').raw().toBuffer();
}

/** The band just inside roll `n`, leaving out what another roll covers. */
export async function rim(outlines, n, size) {
  const [fill, deep, others] = await Promise.all([
    draw([outlines[n]], size, 0.3),
    draw([outlines[n]], size, 2.5),
    draw(outlines.filter((_, i) => i !== n), size, 0.3),
  ]);
  return fill.map((v, i) => (v > 200 && deep[i] < 250 && others[i] < 10 ? 255 : 0));
}

/** Squared distance from every pixel to the nearest set one (Felzenszwalb and Huttenlocher). */
function distances(set, width, height) {
  const out = Float64Array.from(set, (v) => (v ? 0 : 1e12));
  const pass = (start, step, length) => {
    const f = Float64Array.from({ length }, (_, i) => out[start + i * step]);
    const v = [0];
    const z = [-Infinity, Infinity];
    for (let q = 1; q < length; q++) {
      let s;
      for (;;) {
        const p = v.at(-1);
        s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p));
        if (s > z[v.length - 1]) break;
        v.pop();
      }
      v.push(q);
      z[v.length - 1] = s;
      z[v.length] = Infinity;
    }
    for (let q = 0, k = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      out[start + q * step] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < width; x++) pass(x, width, height);
  for (let y = 0; y < height; y++) pass(y * width, 1, width);
  return out;
}

/** Sets every unset region that does not reach the border. */
function fillHoles(set, width, height) {
  const outside = new Uint8Array(set.length);
  const stack = [];
  const visit = (i) => {
    if (set[i] || outside[i]) return;
    outside[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) [x, (height - 1) * width + x].forEach(visit);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(visit);
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i + width < set.length) visit(i + width);
  }
  return outside.map((v) => 1 - v);
}

/**
 * A group of rolls as one shape: the rolls, the gaps narrower than twice `reach` and whatever they
 * enclose. The bridges follow the rolls in curves; elsewhere the ground shows between them.
 */
export async function group(rolls, size, reach) {
  const [width, height] = size;
  const solid = await draw(rolls, size, 0.7);
  const set = solid.map((v) => (v > 127 ? 1 : 0));
  const grown = distances(set, width, height).map((d) => (d <= reach * reach ? 1 : 0));
  // Outside the picture counts as empty, or a shape near the frame would be joined to it.
  const empty = Uint8Array.from(grown, (v, i) => {
    const x = i % width;
    return !v || x === 0 || x === width - 1 || i < width || i >= set.length - width ? 1 : 0;
  });
  const outer = distances(empty, width, height);
  const closed = fillHoles(Uint8Array.from(outer, (d) => (d > reach * reach ? 1 : 0)), width, height);
  // Drawn a little inside, then softened: the edge of a bridge fades like a shadow, and no rim of
  // the old background is carried in around the rolls.
  const depth = distances(Uint8Array.from(closed, (v) => 1 - v), width, height);
  const inner = Buffer.from(Uint8Array.from(depth, (d) => (d > 9 ? 255 : 0)).buffer);
  const soft = await sharp(inner, { raw: { width, height, channels: 1 } }).blur(2).toColourspace('b-w').raw().toBuffer();
  return Buffer.from(solid.map((v, i) => Math.max(v, soft[i])));
}
