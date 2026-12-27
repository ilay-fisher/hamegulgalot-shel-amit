/**
 * The product pictures of DECISIONS D33 as data: which original and mask each one uses, where the
 * cut-out stands on its canvas, and the two colours measured in the original (cream and chocolate)
 * that compose.mjs brings to one shared pair.
 */
import { fileURLToPath } from 'node:url';

/** The committed greyscale masks. */
export const MASKS = fileURLToPath(new URL('./masks', import.meta.url));

const PHOTO_01 = {
  from: 'photo-01.jpeg',
  size: [1538, 2048],
  mask: 'slice',
  cream: [224, 203, 159],
  chocolate: [58, 42, 40],
  // The outline runs along a light cutting board: take that rim of light off the dark dough.
  defringe: true,
};
const PHOTO = { size: [768, 1024] };

/**
 * `canvas` is the output size before the smaller width is made. Without `rotate`, `scale` or `at` the
 * cut-out stays where it was photographed, so a box that the original cuts is cut on the frame edge.
 * `fit` scales the turned cut-out to a share of the canvas and centres it.
 */
export const PICTURES = {
  // The held slice, turned to lie across the square.
  slice: { ...PHOTO_01, canvas: [960, 960], rotate: 56, fit: 0.84 },
  // The same slice for the share image, lying flatter for the wide shape.
  og: { ...PHOTO_01, canvas: [1200, 630], rotate: 80, fit: 0.78 },
  'boxes-1': { ...PHOTO, walls: true, mask: 'boxes-1', from: 'photo-03.jpeg', canvas: [768, 1024], cream: [197, 169, 133], chocolate: [59, 45, 32] },
  // Three stacked boxes. The far one leaves the photograph at the top, so the group stays on that edge.
  'boxes-2': {
    ...PHOTO,
    mask: 'boxes-2',
    walls: true,
    from: 'photo-05.jpeg',
    canvas: [768, 1024],
    scale: 0.95,
    at: ({ canvas, width }) => [(canvas[0] - width) / 2, 0],
    cream: [194, 169, 137],
    chocolate: [72, 57, 46],
  },
  // The hero still: framed as photographed (the rim meets the right edge there), 60px off the top.
  'box-top': {
    ...PHOTO,
    mask: 'box-top',
    from: 'photo-07.jpeg',
    canvas: [768, 880],
    at: ({ left, top }) => [left, top - 60],
    cream: [202, 179, 152],
    chocolate: [61, 48, 47],
  },
  'box-top-2': { ...PHOTO, mask: 'box-top-2', from: 'photo-04.jpeg', canvas: [768, 1024], cream: [220, 194, 162], chocolate: [71, 57, 55] },
};
