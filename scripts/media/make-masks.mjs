// Draws the committed masks of the product pictures from the outlines in outlines.mjs.
// Run after editing an outline: node scripts/media/make-masks.mjs. Needs only Node and sharp.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { draw } from './draw.mjs';
import { OUTLINES } from './outlines.mjs';
import { MASKS, PICTURES } from './pictures.mjs';

const save = (data, [width, height], name) =>
  sharp(data, { raw: { width, height, channels: 1 } })
    .toColourspace('b-w')
    .png({ compressionLevel: 9 })
    .toFile(join(MASKS, name));

mkdirSync(MASKS, { recursive: true });
for (const [id, { product, rolls, sticker, wood }] of Object.entries(OUTLINES)) {
  const { size } = PICTURES[id];
  // A group of rolls has no outline of its own: each roll is cut out alone (D36).
  const alpha = await draw(product ?? rolls, size, 0.7);
  await save(alpha, size, `${id}.png`);
  const stickerAlpha = sticker ? await draw([sticker], size, 0.7) : null;
  if (stickerAlpha) await save(stickerAlpha, size, `${id}-sticker.png`);
  if (product && rolls) {
    // What is seen through a clear box: inside its outline, neither a roll nor the sticker.
    const solid = await draw(rolls, size, 2);
    const through = alpha.map((a, i) => Math.min(a, 255 - solid[i], 255 - (stickerAlpha?.[i] ?? 0)));
    await save(through, size, `${id}-through.png`);
    if (wood) {
      const area = await draw([wood], size, 5);
      await save(through.map((v, i) => Math.min(v, area[i])), size, `${id}-wood.png`);
    }
  }
  process.stdout.write(`mask: ${id}\n`);
}
