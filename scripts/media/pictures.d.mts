/** Types of pictures.mjs, for the tests that import it. */

/** One composed picture: its original, its mask and where the cut-out stands. */
export interface PictureSpec {
  from: string;
  size: number[];
  mask: string;
  canvas: [number, number];
  /** Where the soft toe of the darkest values begins, when not the shared one. */
  toe?: number;
  /** The unsharp mask, when not the shared one. */
  sharpen?: { sigma: number; m1: number; m2: number };
}

/** The folder of committed masks. */
export const MASKS: string;

/** Every composed picture by name; `og` is the share image. */
export const PICTURES: Record<'slice' | 'og' | 'rolls' | 'rolls-2' | 'box', PictureSpec>;
