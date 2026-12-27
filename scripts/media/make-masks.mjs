// Draws scripts/media/masks/*.png (small greyscale files, committed) from the hand-traced outlines.
// Needs only Node and sharp. Run after editing outlines.mjs:  node scripts/media/make-masks.mjs
//   <id>.png          what stays in the picture (white)
//   <id>-through.png  bare background seen through clear plastic: the product without the rolls
//   <id>-line.png     grout lines to take out of that background
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { OUTLINES } from './outlines.mjs';
import { MASKS, PICTURES } from './pictures.mjs';

/** SVG path of a closed Catmull-Rom curve through the points. */
function path(points) {
  const at = (i) => points[(i + points.length) % points.length];
  const curves = points.map((p1, i) => {
    const [p0, p2, p3] = [at(i - 1), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    return `C${c1} ${c2} ${p2}`;
  });
  return `M${points[0]} ${curves.join(' ')}Z`;
}

/** One greyscale layer: the SVG shapes in white on black, softened by `feather` pixels. */
async function raster([width, height], body, feather) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`;
  return sharp(Buffer.from(svg)).blur(feather).toColourspace('b-w').raw().toBuffer();
}

const curve = (shapes) => shapes.map((s) => `<path fill="#fff" d="${path(s)}"/>`).join('');
const polygon = (shapes) => shapes.map((s) => `<polygon fill="#fff" points="${s.join(' ')}"/>`).join('');
const save = (data, [width, height], file) =>
  sharp(data, { raw: { width, height, channels: 1 } })
    .toColourspace('b-w')
    .png({ compressionLevel: 9 })
    .toFile(join(MASKS, file));

mkdirSync(MASKS, { recursive: true });
for (const [id, { product, rolls, lines }] of Object.entries(OUTLINES)) {
  const { size } = PICTURES[id];
  const alpha = await raster(size, curve(product), 0.7);
  await save(alpha, size, `${id}.png`);
  if (rolls) {
    const keep = await raster(size, polygon(rolls), 2);
    // Full strength up to the last soft pixel of the edge, or a yellow hairline stays around the box.
    await save(alpha.map((a, i) => (a ? 255 - keep[i] : 0)), size, `${id}-through.png`);
  }
  if (lines) {
    const strokes = lines.map(
      ([a, b, w]) => `<path stroke="#fff" stroke-width="${w}" stroke-linecap="round" d="M${a} L${b}"/>`,
    );
    await save(await raster(size, strokes.join(''), 1), size, `${id}-line.png`);
  }
  process.stdout.write(`make-masks: ${id}\n`);
}
