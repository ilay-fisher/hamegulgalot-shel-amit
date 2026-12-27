/** Types of pictures.mjs, for the tests that import it. */

/** One composed picture: its original, its mask and where the cut-out stands. */
export interface PictureSpec {
  from: string;
  size: number[];
  mask: string;
  canvas: [number, number];
}

export const MASKS: string;
export const PICTURES: Record<'slice' | 'og' | 'boxes-1' | 'boxes-2' | 'box-top' | 'box-top-2', PictureSpec>;
