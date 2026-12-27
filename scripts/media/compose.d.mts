/** Types of compose.mjs, for the tests that import it. */
import type { PictureSpec } from './pictures.mjs';

export function placedAlpha(spec: PictureSpec): Promise<Buffer>;
export function compose(id: string, spec: PictureSpec, original: string): Promise<Buffer>;
