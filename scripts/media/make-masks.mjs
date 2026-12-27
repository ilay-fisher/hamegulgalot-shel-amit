// Draws the committed masks of the product pictures from the outlines in outlines.mjs.
// Run after editing an outline: node scripts/media/make-masks.mjs. Needs only Node and sharp.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { draw, group } from './draw.mjs';
import { OUTLINES } from './outlines.mjs';
import { MASKS, PICTURES } from './pictures.mjs';

/** How far the shadow between two rolls bridges, in half widths of a gap, original pixels. */
const REACH = 16;

const save = (data, [width, height], name) =>
  sharp(data, { raw: { width, height, channels: 1 } })
    .toColourspace('b-w')
    .png({ compressionLevel: 9 })
    .toFile(join(MASKS, name));

mkdirSync(MASKS, { recursive: true });
for (const [id, { product, rolls, sticker }] of Object.entries(OUTLINES)) {
  const { size } = PICTURES[id];
  // A group of rolls has no outline of its own: it is its rolls and the gaps between them.
  const alpha = product ? await draw(product, size, 0.7) : await group(rolls, size, REACH);
  await save(alpha, size, `${id}.png`);
  const stickerAlpha = sticker ? await draw([sticker], size, 0.7) : null;
  if (stickerAlpha) await save(stickerAlpha, size, `${id}-sticker.png`);
  if (rolls) {
    // Everything inside the outline that is neither a roll nor the sticker.
    const solid = await draw(rolls, size, 2);
    const other = alpha.map((a, i) => Math.min(a, 255 - solid[i], 255 - (stickerAlpha?.[i] ?? 0)));
    await save(other, size, `${id}-${product ? 'through' : 'gap'}.png`);
  }
  process.stdout.write(`mask: ${id}\n`);
}
