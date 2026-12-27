// The product pictures (DECISIONS D34): the original each comes from, its masks, the canvas it stands
// on, how large and where, and the cream and chocolate measured in it, which compose.mjs maps onto
// one shared pair.
import { fileURLToPath } from 'node:url';

/** The folder of committed masks, made by make-masks.mjs. */
export const MASKS = fileURLToPath(new URL('./masks', import.meta.url));

const PHOTO = { size: [768, 1024] };

const SLICE = {
  from: 'photo-01.jpeg',
  size: [1538, 2048],
  mask: 'slice',
  cream: [224, 203, 159],
  chocolate: [58, 42, 40],
};

/** Every composed picture, by name; `og` is the share image. */
export const PICTURES = {
  // The slice lies on the diagonal in its square and flatter in the wide share image.
  slice: { ...SLICE, canvas: [960, 960], rotate: 56, fit: 0.84 },
  og: { ...SLICE, canvas: [1200, 630], rotate: 80, fit: 0.78 },
  rolls: { ...PHOTO, mask: 'rolls', from: 'photo-07.jpeg', canvas: [768, 880], fit: 0.86, cream: [202, 179, 152], chocolate: [61, 48, 47] },
  // Frames from 1:1 to 16:9 crop this one: the rolls keep to the middle of it.
  'rolls-2': { ...PHOTO, mask: 'rolls-2', from: 'photo-04.jpeg', canvas: [960, 720], fit: 0.86, cream: [220, 194, 162], chocolate: [71, 57, 55] },
  // Turned so that the sticker reads upright; the edge the photograph cuts lies on the lower edge.
  box: { ...PHOTO, mask: 'box', from: 'photo-10.jpeg', canvas: [960, 720], rotate: 180, fit: 0.94, anchor: 'bottom', cream: [178, 162, 130], chocolate: [50, 42, 30],
    // Its dough lies in the shade of the lid: lifted further and sharpened less than the others.
    toe: 58, sharpen: { sigma: 0.8, m1: 0.15, m2: 0.5 } },
};
