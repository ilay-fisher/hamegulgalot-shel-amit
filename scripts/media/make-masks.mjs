// Draws the committed masks of the product pictures from the outlines in outlines.mjs.
// Run after editing an outline: node scripts/media/make-masks.mjs. Needs only Node and sharp.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { OUTLINES } from './outlines.mjs';
import { MASKS, PICTURES } from './pictures.mjs';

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

const polygon = (points) => `M${points.map((p) => p.map(round).join()).join('L')}Z`;

/** White paths on black, as one byte per pixel, softened by `blur`. */
async function draw(paths, [width, height], blur) {
  const body = paths.map((d) => `<path d="${d}" fill="#fff"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`;
  return sharp(Buffer.from(svg)).removeAlpha().blur(blur).toColourspace('b-w').raw().toBuffer();
}

const save = (data, [width, height], name) =>
  sharp(data, { raw: { width, height, channels: 1 } })
    .toColourspace('b-w')
    .png({ compressionLevel: 9 })
    .toFile(join(MASKS, name));

mkdirSync(MASKS, { recursive: true });
for (const [id, { product, rolls, core, sticker }] of Object.entries(OUTLINES)) {
  const { size } = PICTURES[id];
  const rollPaths = (rolls ?? []).map(curve);
  // A group of rolls has no outline of its own: it is its rolls and the gaps between them.
  const alpha = await draw(product ? product.map(curve) : [...rollPaths, polygon(core)], size, 0.7);
  await save(alpha, size, `${id}.png`);
  const stickerAlpha = sticker ? await draw([curve(sticker)], size, 0.7) : null;
  if (stickerAlpha) await save(stickerAlpha, size, `${id}-sticker.png`);
  if (rolls) {
    // Everything inside the outline that is neither a roll nor the sticker.
    const solid = await draw(rollPaths, size, 2);
    const other = alpha.map((a, i) => Math.min(a, 255 - solid[i], 255 - (stickerAlpha?.[i] ?? 0)));
    await save(other, size, `${id}-${product ? 'through' : 'gap'}.png`);
  }
  process.stdout.write(`mask: ${id}\n`);
}
