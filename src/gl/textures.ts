/**
 * The textures of the scene. The cut face and the crust are cut from the owner's photographs by
 * `scripts/media/roll.mjs` (DECISIONS D39) and load with the lazy scene, so they never hold up the
 * words. Only the soft contact shadow is painted here.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { createLogger } from '../lib/logger';

const log = createLogger('textures');

/** Where the two photo textures are served from. */
export const ROLL_TEXTURES = {
  face: `${import.meta.env.BASE_URL}media/roll-face.webp`,
  crust: `${import.meta.env.BASE_URL}media/roll-crust.webp`,
};

/** Loads one picture as a texture. Replaced in tests. */
export type LoadTexture = (url: string) => Promise<Texture>;

const fromNetwork: LoadTexture = (url) => new TextureLoader().loadAsync(url);

/**
 * Loads the cut face and the crust together. Rejects, naming the picture, when either fails, after
 * releasing the one that did load: the hero then shows its still picture.
 */
export async function loadRollTextures(load: LoadTexture = fromNetwork): Promise<{ face: Texture; crust: Texture }> {
  const urls = [ROLL_TEXTURES.face, ROLL_TEXTURES.crust];
  const results = await Promise.allSettled(urls.map((url) => load(url)));
  const failed = results.findIndex((r) => r.status === 'rejected');
  if (failed >= 0) {
    for (const r of results) if (r.status === 'fulfilled') r.value.dispose();
    throw new Error(`texture did not load: ${urls[failed]}`, {
      cause: (results[failed] as PromiseRejectedResult).reason,
    });
  }
  const [face, crust] = results.map((r) => (r as PromiseFulfilledResult<Texture>).value) as [Texture, Texture];
  for (const texture of [face, crust]) {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
  }
  // The strip goes once around the slice and meets itself.
  crust.wrapS = RepeatWrapping;
  return { face, crust };
}

/** A soft warm ellipse under the slice. */
export function shadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(105, 66, 28, 0.42)');
    g.addColorStop(0.55, 'rgba(105, 66, 28, 0.16)');
    g.addColorStop(1, 'rgba(105, 66, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  } else log.warn('no 2d context: the shadow stays blank');
  return new CanvasTexture(canvas);
}
