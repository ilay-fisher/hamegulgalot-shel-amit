/** D39: the two photo textures load with the scene; a failure rejects, so the hero shows the still. */
import { RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { loadRollTextures, ROLL_TEXTURES } from './textures';

describe('loadRollTextures', () => {
  it('loads the cut face and the crust from the site itself', async () => {
    const asked: string[] = [];
    const { face, crust } = await loadRollTextures(async (url) => {
      asked.push(url);
      return new Texture();
    });
    expect(asked).toEqual([ROLL_TEXTURES.face, ROLL_TEXTURES.crust]);
    for (const url of asked) expect(url).toMatch(/^\/media\/roll-\w+\.webp$/);
    for (const t of [face, crust]) expect(t.colorSpace).toBe(SRGBColorSpace);
    expect(crust.wrapS).toBe(RepeatWrapping);
  });

  it('rejects, naming the picture, and releases the one that did load', async () => {
    const loaded = new Texture();
    const dispose = vi.spyOn(loaded, 'dispose');
    await expect(
      loadRollTextures(async (url) => {
        if (url === ROLL_TEXTURES.crust) throw new Error('404');
        return loaded;
      }),
    ).rejects.toThrow(ROLL_TEXTURES.crust);
    expect(dispose).toHaveBeenCalledOnce();
  });
});
