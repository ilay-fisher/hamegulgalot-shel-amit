// @vitest-environment node
/**
 * The processed media: every manifest entry exists on disk, comes from input/ and has COPY.md alt
 * text. The product pictures stand on the caramel ground of DECISIONS D34.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { placedAlpha, placedMask } from '../../scripts/media/compose.mjs';
import { draw, rim } from '../../scripts/media/draw.mjs';
import { OUTLINES } from '../../scripts/media/outlines.mjs';
import { swapInto, videoKey } from '../../scripts/media/output.mjs';
import { PICTURES } from '../../scripts/media/pictures.mjs';

interface Entry {
  alt: string;
  source: string;
  width: number;
  height: number;
  files: { src: string; type: string; width: number }[];
  poster?: string;
  made?: string;
}

const root = process.cwd();
const manifest = JSON.parse(
  readFileSync(join(root, 'public/media/manifest.json'), 'utf8'),
) as Record<string, Entry>;
const md = readFileSync(join(root, 'docs/COPY.md'), 'utf8');

describe('public/media/manifest.json', () => {
  it('has exactly the media the page uses (D34)', () => {
    expect(Object.keys(manifest).sort()).toEqual(
      ['box', 'coffee-1', 'process', 'process-slice', 'rolls', 'rolls-2', 'slice'],
    );
    const files = readdirSync(join(root, 'public/media'));
    expect(files.filter((f) => /^(glove|hero|coffee-2|boxes-|box-top)/.test(f))).toEqual([]);
  });

  it.each([
    ['slice', 'photo-01'],
    ['rolls', 'photo-07'],
    ['rolls-2', 'photo-04'],
    ['box', 'photo-10'],
    ['coffee-1', 'photo-09'],
  ])('%s is made from %s', (id, photo) => {
    expect(manifest[id]?.source).toBe(`input/photos/${photo}.jpeg`);
  });

  it('gives the slice its own alt text, square', () => {
    expect(manifest.slice?.alt).toBe('פרוסת מגולגלת שוקולד עם ספירלה של קרם קינדר');
    expect(manifest.slice?.width).toBe(manifest.slice?.height);
  });

  it('names the rolls without a box, and the single box, by what they show', () => {
    for (const id of ['rolls', 'rolls-2']) {
      expect(manifest[id]?.alt, id).toBe('מגולגלות שוקולד פרוסות עם ספירלה של קרם קינדר');
    }
    expect(manifest.box?.alt).toBe('מגולגלות מסודרות בקופסה שקופה');
  });

  it.each(Object.entries(manifest))('%s: files exist, source is input/, alt is copy', (_id, e) => {
    expect(e.source).toMatch(/^input\/(photos|video)\/[\w.-]+$/);
    expect(md).toContain(`: \`${e.alt}\``);
    expect(e.width).toBeGreaterThan(0);
    expect(e.height).toBeGreaterThan(0);
    for (const f of e.files) expect(existsSync(join(root, 'public', f.src)), f.src).toBe(true);
    if (e.poster) expect(existsSync(join(root, 'public', e.poster))).toBe(true);
  });

  it('gives each still two widths in AVIF, WebP and JPEG', () => {
    for (const [id, e] of Object.entries(manifest)) {
      if (id === 'process') continue;
      for (const type of ['image/avif', 'image/webp', 'image/jpeg']) {
        expect(e.files.filter((f) => f.type === type), `${id} ${type}`).toHaveLength(2);
      }
    }
  });

  it('ships the video muted-ready as MP4 and WebM with a poster', () => {
    const v = manifest.process!;
    expect(v.files.map((f) => f.type).sort()).toEqual(['video/mp4', 'video/webm']);
    expect(v.poster).toMatch(/\.jpg$/);
    expect(v.made, 'the key that spares a re-encode').toMatch(/^[0-9a-f]{64}$/);
  });
});

const NEW = ['slice', 'rolls', 'rolls-2', 'box'] as const;
/** The caramel ground, lit from the middle to the corners (D34). */
const NEAR = [226, 190, 146];
const FAR = [186, 140, 96];
const luma = (r: number, g: number, b: number) => 0.21 * r + 0.72 * g + 0.07 * b;
/** Raw RGB of a picture in public/. */
const pixels = async (file: string) =>
  sharp(join(root, 'public', file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const largestJpeg = (id: string) => manifest[id]!.files.filter((f) => f.type === 'image/jpeg').at(-1)!.src;

/** The pixels of a finished picture, split by the placed cut-out into product and clear ground. */
async function split(file: string, id: keyof typeof PICTURES) {
  const [width, height] = PICTURES[id].canvas;
  const alpha = await placedAlpha(PICTURES[id]);
  // Grow the product by a few pixels: its own soft edge is not ground.
  const near = await sharp(alpha, { raw: { width, height, channels: 1 } })
    .blur(3)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const data = await sharp(join(root, 'public', file)).resize(width, height).removeAlpha().raw().toBuffer();
  const product: number[][] = [];
  const ground: number[][] = [];
  for (let i = 0; i < width * height; i++) {
    const rgb = [data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!];
    if (alpha[i] === 255) product.push(rgb);
    else if (near[i] === 0) ground.push(rgb);
  }
  return { product, ground };
}

const median = (v: number[]) => v.sort((x, y) => x - y)[v.length >> 1]!;
/** The median of the lit cream inside the rolls, or on the whole cut-out where none are outlined. */
async function cream(id: (typeof NEW)[number]) {
  const spec = PICTURES[id];
  const [width, height] = spec.canvas;
  const { rolls, product } = OUTLINES[id];
  const inside = await placedMask(spec, await draw(rolls ?? product!, spec.size, 0.7));
  const sticker = OUTLINES[id].sticker;
  const covered = sticker ? await placedMask(spec, await draw([sticker], spec.size, 0.7)) : null;
  const data = await sharp(join(root, 'public', largestJpeg(id))).resize(width, height).removeAlpha().raw().toBuffer();
  const lit: number[][] = [[], [], []];
  inside.forEach((m, i) => {
    if (m < 255 || covered?.[i]) return;
    if (luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!) > 170) lit.forEach((v, c) => v.push(data[i * 3 + c]!));
  });
  return lit.map(median);
}

/** Not caramel or its shadow: black, or as grey or cold as plastic, tile or grout. */
const strays = (ground: number[][]) =>
  ground.filter(([r, g, b]) => luma(r!, g!, b!) < 70 || r! - b! < 30).length;

describe('the caramel ground (D34)', () => {
  it.each(NEW)('%s: the corners are caramel', async (id) => {
    const { data, info } = await pixels(largestJpeg(id));
    for (const [x, y] of [[4, 4], [info.width - 5, 4], [4, info.height - 5], [info.width - 5, info.height - 5]]) {
      const i = (y! * info.width + x!) * 3;
      for (let c = 0; c < 3; c++) {
        expect(data[i + c]!, `${id} ${x},${y}`).toBeGreaterThanOrEqual(FAR[c]! - 25);
        expect(data[i + c]!, `${id} ${x},${y}`).toBeLessThanOrEqual(NEAR[c]! + 12);
      }
    }
  });

  it.each(NEW)('%s: nothing of the old background lies outside the product', async (id) => {
    expect(strays((await split(largestJpeg(id), id)).ground)).toBe(0);
  });

  it('gives the share image the same clean slice, 1200x630', async () => {
    const { info } = await pixels('og.jpg');
    expect([info.width, info.height]).toEqual([1200, 630]);
    expect(strays((await split('og.jpg', 'og')).ground)).toBe(0);
  });

  it.each(NEW)('%s: no crushed black, no blue chocolate, cream that is not yellow', async (id) => {
    const { product } = await split(largestJpeg(id), id);
    const share = (test: (p: number[]) => boolean) => product.filter(test).length / product.length;
    expect(share(([r, g, b]) => luma(r!, g!, b!) < 10), 'crushed').toBeLessThan(0.005);
    expect(share(([r, g, b]) => Math.min(r!, g!, b!) > 250), 'clipped').toBeLessThan(0.005);
    const channels = (from: number, to: number) => {
      const some = product.filter(([r, g, b]) => luma(r!, g!, b!) > from && luma(r!, g!, b!) < to);
      return [0, 1, 2].map((c) => median(some.map((p) => p[c]!)));
    };
    const [dr, dg, db] = channels(20, 80);
    expect(dr! - db!, 'chocolate is brown').toBeGreaterThanOrEqual(8);
    expect(dr! - dg!).toBeGreaterThanOrEqual(5);
    // Warm ivory: red clearly above green and green above blue, never grey-green. Measured on the
    // rolls themselves: a box's clear plastic is not cream.
    const [cr, cg, cb] = await cream(id);
    expect(cr, 'cream is lit').toBeGreaterThanOrEqual(236);
    expect(cr! - cg!).toBeGreaterThanOrEqual(14);
    expect(cr! - cg!).toBeLessThanOrEqual(30);
    expect(cg! - cb!).toBeGreaterThanOrEqual(24);
    expect(cg! - cb!, 'cream is not yellow').toBeLessThanOrEqual(46);
  });
});

describe('the cut-outs (D34)', () => {
  it.each(['slice', 'rolls', 'rolls-2'] as const)('%s: dough goes all round every roll', async (id) => {
    const spec = PICTURES[id];
    const outlines = OUTLINES[id].rolls ?? OUTLINES[id].product!;
    const [width, height] = spec.canvas;
    const data = await sharp(join(root, 'public', largestJpeg(id))).resize(width, height).removeAlpha().raw().toBuffer();
    for (const n of outlines.keys()) {
      const edge = await placedMask(spec, await rim(outlines, n, spec.size));
      let all = 0;
      let light = 0;
      edge.forEach((m, i) => {
        if (m < 200) return;
        all++;
        if (luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!) > 140) light++;
      });
      expect(all, `roll ${n} has a rim`).toBeGreaterThan(100);
      expect(light / all, `roll ${n}: cream or counter on the outline`).toBeLessThan(0.03);
    }
  });

  /** The bounds of the placed product, as fractions of the canvas. */
  async function bounds(id: 'rolls-2' | 'box') {
    const [width, height] = PICTURES[id].canvas;
    const alpha = await placedAlpha(PICTURES[id]);
    const xs: number[] = [];
    const ys: number[] = [];
    alpha.forEach((a, i) => {
      if (a < 128) return;
      xs.push(i % width);
      ys.push(Math.floor(i / width));
    });
    const [left, right] = xs.reduce(([l, r], x) => [Math.min(l!, x), Math.max(r!, x + 1)], [width, 0]);
    const [top, bottom] = [ys[0]!, ys.at(-1)! + 1];
    return { left: left! / width, right: right! / width, top: top / height, bottom: bottom / height };
  }

  it('crops to the rolls: they fill 84 to 88% of the short side, centred', async () => {
    const b = await bounds('rolls-2');
    expect(b.bottom - b.top).toBeGreaterThanOrEqual(0.84);
    expect(b.bottom - b.top).toBeLessThanOrEqual(0.88);
    expect(Math.abs(b.left - (1 - b.right))).toBeLessThan(0.01);
    expect(Math.abs(b.top - (1 - b.bottom))).toBeLessThan(0.01);
  });

  it('crops to the box: rim near the top, sides nearly full, cut on the lower edge', async () => {
    const b = await bounds('box');
    expect(b.top).toBeGreaterThanOrEqual(0.05);
    expect(b.top).toBeLessThanOrEqual(0.07);
    expect(b.right - b.left).toBeGreaterThanOrEqual(0.9);
    expect(b.bottom).toBe(1);
  });
});

describe('file weights (bytes of the file on main each one replaces, times 1.2)', () => {
  const limits: Record<string, number[]> = {
    // [small avif, webp, jpg, large avif, webp, jpg]; the slice at most the glove (D33).
    slice: [37963, 51752, 75950, 96100, 115358, 209881],
    rolls: [33457, 54806, 61975, 72621, 102408, 135660], // box-top
    'rolls-2': [29248, 51026, 67812, 59625, 90722, 138024], // boxes-1
    box: [32625, 52636, 66822, 69458, 94704, 137775], // box-top-2
    'coffee-1': [18660, 22298, 34894, 34388, 40056, 69136],
  };

  it.each(Object.entries(limits))('%s', (id, max) => {
    const sizes = manifest[id]!.files.map((f) => statSync(join(root, 'public', f.src)).size);
    sizes.forEach((size, i) => expect(size, manifest[id]!.files[i]!.src).toBeLessThanOrEqual(max[i]!));
  });

  it('og.jpg', () => {
    expect(statSync(join(root, 'public/og.jpg')).size).toBeLessThanOrEqual(108135);
  });
});

describe('writing the media', () => {
  const folder = () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'media-')), 'media');
    mkdirSync(dir);
    writeFileSync(join(dir, 'old'), 'old');
    return dir;
  };

  it('keeps the folder as it was when a step fails', async () => {
    const dir = folder();
    const failing = swapInto(dir, (next: string) => {
      writeFileSync(join(next, 'half'), 'half');
      return Promise.reject(new Error('no ffmpeg'));
    });
    await expect(failing).rejects.toThrow('no ffmpeg');
    expect(readdirSync(dir)).toEqual(['old']);
    expect(readdirSync(join(dir, '..'))).toEqual(['media']);
    rmSync(join(dir, '..'), { recursive: true });
  });

  it('swaps the new folder in when every step succeeds', async () => {
    const dir = folder();
    await swapInto(dir, (next: string) => {
      writeFileSync(join(next, 'new'), 'new');
      return Promise.resolve();
    });
    expect(readdirSync(dir)).toEqual(['new']);
    expect(readdirSync(join(dir, '..'))).toEqual(['media']);
    rmSync(join(dir, '..'), { recursive: true });
  });

  it('gives the video a new key only when its source or settings change', () => {
    const file = join(folder(), 'old');
    const key = videoKey(file, ['-crf', '38']);
    expect(videoKey(file, ['-crf', '38'])).toBe(key);
    expect(videoKey(file, ['-crf', '30'])).not.toBe(key);
    writeFileSync(file, 'other source');
    expect(videoKey(file, ['-crf', '38'])).not.toBe(key);
  });
});

describe('the making-of files, which D34 leaves alone', () => {
  it.each([
    ['process-poster.jpg', '930cf7e3cfc68479fa683d40bd95b52ddfffd1473803af9c83c2ab9298e21ade'],
    ['process-slice-480.avif', '0a2bb527552be843ee0004a8cadfd9a21a5991c50caf477a18e4d900dcc96fab'],
    ['process-slice-480.jpg', '35fff4eed0070fbc6edcf4fd9246f27a078986fca10082d95ffeb8d2123728c9'],
    ['process-slice-480.webp', 'f05992f8b57a86240def04debd621f79a6c2647cc16104fc4ab4a093dfbc92e3'],
    ['process-slice-540.avif', '8ef1fb3bd69116577f1214341dde9b7c368a85dd31332514354ab5b22dc6932b'],
    ['process-slice-540.jpg', '5523c81d24bf2c3cfa53c61465440e19d166ee588c87c73921e9701e3cee14be'],
    ['process-slice-540.webp', '81f35da6cd54b1751844da4b74e52ea62246bc2371f754e656aabb0a31bccbab'],
    ['process.mp4', '92f9a0f9807af423e46eaeebd8baf5e5b68e887c1d4724c4f8f1bfeda011cb37'],
    ['process.webm', '2af0d999aff1ca2ecf8647c8fdff1ebc58844e5be5ab505f86e289a07dde0a9c'],
  ])('%s is unchanged byte for byte', (file, sha) => {
    const bytes = readFileSync(join(root, 'public/media', file));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
  });
});
