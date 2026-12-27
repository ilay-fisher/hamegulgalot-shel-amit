/** Types of compose.mjs, for the tests that import it. */
import type { PictureSpec } from './pictures.mjs';

/** Where the product stands on the canvas, one byte per pixel (255 inside). */
export function placedAlpha(spec: PictureSpec): Promise<Buffer>;

/** Raw RGB of a picture's whole canvas, composed from its original and the committed masks. */
export function compose(id: string, spec: PictureSpec, originalPath: string): Promise<Buffer>;

/** A mask in original pixels, carried to the canvas exactly as the picture's cut-out is. */
export function placedMask(spec: PictureSpec, mask: Buffer): Promise<Buffer>;
