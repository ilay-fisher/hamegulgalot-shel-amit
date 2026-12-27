/** Types of outlines.mjs, for the tests that import it. */
import type { Outline } from './draw.mjs';

/** The traced outlines of each cut-out, by mask name. */
export const OUTLINES: Record<
  'slice' | 'rolls' | 'rolls-2' | 'box',
  { product?: Outline[]; rolls?: Outline[]; sticker?: Outline; wood?: Outline }
>;
