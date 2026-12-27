// @vitest-environment node
/**
 * The processed media: every manifest entry exists on disk, comes from input/ and has COPY.md alt
 * text. The product pictures stand on the caramel ground of DECISIONS D34.
 */
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { placedAlpha, placedMask } from '../../scripts/media/compose.mjs';
import { draw, rim } from '../../scripts/media/draw.mjs';
import { OUTLINES } from '../../scripts/media/outlines.mjs';
import { swapInto, videoKey } from '../../scripts/media/output.mjs';
import { OUTLINE, UV_HALF_HEIGHT, UV_HALF_WIDTH } from '../../src/gl/rollOutline';
import { WALL } from '../../src/gl/sliceGeometry';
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
      expect(manifest[id]?.alt, id).toBe('פרוסות מגולגלת שוקולד עם ספירלות של קרם קינדר');
    }
    expect(manifest.box?.alt).toBe('פרוסות מגולגלת בקופסה שקופה עם מדבקת Hand Made');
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
    expect(cr, 'cream is lit').toBeGreaterThanOrEqual(232);
    expect(cr! - cg!).toBeGreaterThanOrEqual(14);
    expect(cr! - cg!).toBeLessThanOrEqual(30);
    expect(cg! - cb!).toBeGreaterThanOrEqual(24);
    expect(cg! - cb!, 'cream is not yellow').toBeLessThanOrEqual(46);
  });
});

/** How many separate shapes a mask holds. */
function shapes(alpha: Buffer, width: number) {
  const seen = new Uint8Array(alpha.length);
  let count = 0;
  for (let start = 0; start < alpha.length; start++) {
    if (seen[start] || alpha[start]! < 128) continue;
    count++;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (j < 0 || j >= alpha.length || seen[j] || alpha[j]! < 128) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return count;
}

describe('the cut-outs (D34, D36)', () => {
  it.each(['rolls', 'rolls-2'] as const)('%s: every roll stands alone on the ground', async (id) => {
    expect(shapes(await placedAlpha(PICTURES[id]), PICTURES[id].canvas[0]!)).toBe(OUTLINES[id].rolls!.length);
  });

  it.each(['slice', 'rolls', 'rolls-2'] as const)('%s: no outline doubles back on itself', (id) => {
    for (const [n, outline] of (OUTLINES[id].rolls ?? OUTLINES[id].product!).entries()) {
      const at = (i: number) => outline[(i + outline.length) % outline.length]!;
      outline.forEach((p, i) => {
        const into = Math.atan2(p[1]! - at(i - 1)[1]!, p[0]! - at(i - 1)[0]!);
        const out = Math.atan2(at(i + 1)[1]! - p[1]!, at(i + 1)[0]! - p[0]!);
        const turn = Math.abs(Math.atan2(Math.sin(out - into), Math.cos(out - into))) * (180 / Math.PI);
        expect(turn, `outline ${n} at ${p.join()}`).toBeLessThan(100);
      });
    }
  });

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

describe('one product under one light', () => {
  /** The cream of the roll on the saucer in coffee-1: the face of the upper slice, its lit fifth. */
  async function coffeeCream() {
    const { data, info } = await sharp(join(root, 'public', largestJpeg('coffee-1'))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const face = [[80, 412], [120, 400], [200, 416], [280, 464], [360, 592], [352, 608], [280, 576], [180, 496], [100, 440]];
    const points = face.map((p) => p.join()).join(' ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect width="100%" height="100%" fill="#000"/><polygon points="${points}" fill="#fff"/></svg>`;
    const mask = await sharp(Buffer.from(svg)).toColourspace('b-w').raw().toBuffer();
    const lit: number[][] = [[], [], []];
    mask.forEach((m, i) => {
      if (m < 255 || luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!) <= 130) return;
      lit.forEach((v, c) => v.push(data[i * 3 + c]!));
    });
    return lit.map((v) => v.sort((a, b) => a - b)[Math.floor(v.length * 0.8)]!);
  }

  const ALL = ['slice', 'rolls', 'rolls-2', 'box'] as const;

  it('gives every picture the same cream, lit near 240,218,180', async () => {
    const creams = await Promise.all(ALL.map((id) => cream(id)));
    for (const c of [0, 1, 2]) {
      const values = creams.map((x) => x[c]!);
      expect(Math.max(...values) - Math.min(...values), `channel ${c}`).toBeLessThanOrEqual(12);
    }
    creams.forEach(([r, g, b], n) => {
      expect(Math.abs(r! - 240), ALL[n]).toBeLessThanOrEqual(6);
      expect(Math.abs(g! - 218), ALL[n]).toBeLessThanOrEqual(8);
      expect(Math.abs(b! - 180), ALL[n]).toBeLessThanOrEqual(9);
    });
  });

  it('keeps that cream close in hue to the cream in coffee-1', async () => {
    const [cr, cg, cb] = await coffeeCream();
    for (const id of ALL) {
      const [r, g, b] = await cream(id);
      expect(Math.abs(g! / r! - cg! / cr!), `${id} green`).toBeLessThanOrEqual(0.06);
      expect(Math.abs(b! / r! - cb! / cr!), `${id} blue`).toBeLessThanOrEqual(0.06);
    }
  });

  it.each(ALL)('%s: dark brown, not black', async (id) => {
    const spec = PICTURES[id];
    const data = await sharp(join(root, 'public', largestJpeg(id))).removeAlpha().raw().toBuffer();
    const product = await placedAlpha(spec);
    let all = 0;
    let black = 0;
    product.forEach((a, i) => {
      if (a < 255) return;
      all++;
      if (luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!) < 20) black++;
    });
    expect(black / all).toBeLessThan(0.03);
  });

  it('shows no table through the clear box', async () => {
    const spec = PICTURES.box;
    const data = await sharp(join(root, 'public', largestJpeg('box'))).removeAlpha().raw().toBuffer();
    const wood = await placedMask(spec, await draw([OUTLINES.box.wood!], spec.size, 5));
    const rolls = await placedMask(spec, await draw([...OUTLINES.box.rolls!, OUTLINES.box.sticker!], spec.size, 4));
    let all = 0;
    let dark = 0;
    wood.forEach((m, i) => {
      if (m < 250 || rolls[i]) return;
      all++;
      if (luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!) < 140) dark++;
    });
    expect(all).toBeGreaterThan(5000);
    expect(dark / all, 'grain or seams').toBeLessThan(0.005);
  });
});

describe('published pictures carry no metadata', () => {
  const files = [...readdirSync(join(root, 'public/media')).filter((f) => /\.(avif|webp|jpe?g|png)$/.test(f)).map((f) => `media/${f}`), 'og.jpg'];
  it.each(files)('%s', async (file) => {
    const { exif, xmp, iptc, icc } = await sharp(join(root, 'public', file)).metadata();
    expect({ exif, xmp, iptc, icc }).toEqual({ exif: undefined, xmp: undefined, iptc: undefined, icc: undefined });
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

  /** A repo with public/media and public/og.jpg, and the work folder outside public. */
  function site() {
    const base = mkdtempSync(join(tmpdir(), 'site-'));
    const dir = join(base, 'public/media');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'old'), 'old');
    const og = join(base, 'public/og.jpg');
    writeFileSync(og, 'old og');
    return { base, dir, og, work: join(base, '.media-work') };
  }
  const fill = (next: string, [og]: string[]) => {
    writeFileSync(join(next, 'new'), 'new');
    writeFileSync(og!, 'new og');
    return Promise.resolve();
  };

  it('builds outside public and writes the share image in the same swap', async () => {
    const { base, dir, og, work } = site();
    await swapInto(dir, (next: string, staged: string[]) => {
      expect(next.startsWith(join(base, 'public'))).toBe(false);
      expect(readFileSync(og, 'utf8'), 'untouched while building').toBe('old og');
      return fill(next, staged);
    }, { work, files: [og] });
    expect(readdirSync(dir)).toEqual(['new']);
    expect(readFileSync(og, 'utf8')).toBe('new og');
    expect(readdirSync(base)).toEqual(['public']);
    rmSync(base, { recursive: true });
  });

  it.each([2, 3, 4])('restores both when move %i of the swap fails', async (failing) => {
    const { base, dir, og, work } = site();
    let moves = 0;
    const rename = (from: string, to: string) => {
      if (++moves === failing) throw new Error('disk full');
      renameSync(from, to);
    };
    await expect(swapInto(dir, fill, { work, files: [og], rename })).rejects.toThrow('disk full');
    expect(readdirSync(dir)).toEqual(['old']);
    expect(readFileSync(og, 'utf8')).toBe('old og');
    rmSync(base, { recursive: true });
  });

  it('recovers at the start from a run that was killed between two moves', async () => {
    const { base, dir, og, work } = site();
    // As a killed run leaves it: the old folder moved aside, a half built one beside it.
    mkdirSync(join(work, 'next'), { recursive: true });
    renameSync(dir, join(work, 'old-0'));
    writeFileSync(join(work, 'next/half'), 'half');
    const failing = swapInto(dir, () => Promise.reject(new Error('no ffmpeg')), { work, files: [og] });
    await expect(failing).rejects.toThrow('no ffmpeg');
    expect(readdirSync(dir)).toEqual(['old']);
    expect(readdirSync(base)).toEqual(['public']);
    rmSync(base, { recursive: true });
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

/** D39: the two textures of the 3D roll, cut from the owner's photographs. */
describe('the textures of the 3D roll', () => {
  const file = (name: string) => join(root, 'public/media', `roll-${name}.webp`);
  const read = async (name: string) =>
    sharp(file(name)).removeAlpha().raw().toBuffer({ resolveWithObject: true });

  it('are small WebP files without EXIF', async () => {
    let bytes = 0;
    for (const name of ['face', 'crust']) {
      const meta = await sharp(file(name)).metadata();
      expect(meta.format, name).toBe('webp');
      expect(meta.exif, name).toBeUndefined();
      expect(meta.xmp, name).toBeUndefined();
      bytes += statSync(file(name)).size;
    }
    expect(bytes).toBeLessThan(110_000);
  });

  it('has a long flat cut face with dough bled to every edge', async () => {
    const { data, info } = await read('face');
    expect(info.width / info.height).toBeGreaterThan(2.8);
    const { width, height } = info;
    const border: number[] = [];
    for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
    for (let y = 0; y < height; y++) border.push(y * width, y * width + width - 1);
    // Near black-brown all round: no caramel ground, wood, glove glint or cream.
    for (const i of border) {
      expect(luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!), `pixel ${i}`).toBeLessThan(85);
    }
  });

  it('is lit evenly: the cream has one tone from end to end', async () => {
    const { data, info } = await read('face');
    const ends: number[][] = [[], [], []];
    for (let i = 0; i < info.width * info.height; i++) {
      const light = luma(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!);
      if (light > 170) ends[Math.floor(((i % info.width) / info.width) * 3)]!.push(light);
    }
    const middle = ends.map(median);
    expect(Math.max(...middle) - Math.min(...middle)).toBeLessThan(9);
  });

  /** The cut face, read at a place given in the scene units of the outline. */
  const faceAt = async () => {
    const { data, info } = await read('face');
    return (x: number, y: number) => {
      const u = Math.round((x / (2 * UV_HALF_WIDTH) + 0.5) * (info.width - 1));
      const v = Math.round((0.5 - y / (2 * UV_HALF_HEIGHT)) * (info.height - 1));
      const i = (v * info.width + u) * 3;
      return luma(data[i]!, data[i + 1]!, data[i + 2]!);
    };
  };

  it('fits the outline: dough at the rim all the way round, the filling just inside it', async () => {
    const at = await faceAt();
    let dough = 0;
    let filled = 0;
    OUTLINE.forEach(([x, y], i) => {
      const [ax, ay] = OUTLINE[(i + OUTLINE.length - 1) % OUTLINE.length]!;
      const [bx, by] = OUTLINE[(i + 1) % OUTLINE.length]!;
      const length = Math.hypot(bx - ax, by - ay);
      // Inwards, for a counter-clockwise outline.
      const [nx, ny] = [-(by - ay) / length, (bx - ax) / length];
      if (at(x + nx * 0.03, y + ny * 0.03) < 90) dough++;
      if (Array.from({ length: 30 }, (_, d) => at(x + nx * d * 0.015, y + ny * d * 0.015)).some((v) => v > 160)) filled++;
    });
    expect(dough / OUTLINE.length).toBeGreaterThan(0.95);
    expect(filled / OUTLINE.length).toBeGreaterThan(0.85);
  });

  it('has the spiral: cream and dough take turns along the middle lines', async () => {
    const at = await faceAt();
    for (const line of [
      (t: number) => at(t * UV_HALF_WIDTH, 0),
      (t: number) => at(0, t * UV_HALF_HEIGHT),
    ]) {
      const kinds = Array.from({ length: 400 }, (_, i) => line((i / 399) * 1.9 - 0.95))
        .filter((v) => v < 80 || v > 160)
        .map((v) => v > 160);
      const changes = kinds.filter((v, i) => i && v !== kinds[i - 1]).length;
      expect(changes).toBeGreaterThanOrEqual(6);
    }
  });

  it('gives the crust the same scale along the wall and across it', async () => {
    const meta = await sharp(file('crust')).metadata();
    const along = meta.width / WALL.around;
    const across = meta.height / WALL.across;
    expect(along / across).toBeGreaterThan(0.97);
    expect(along / across).toBeLessThan(1.03);
    // At least the grain the photographs hold.
    expect(across).toBeGreaterThan(100);
  });

  it('has dark crust that wraps around without a seam', async () => {
    const { data, info } = await read('crust');
    const { width, height } = info;
    const at = (x: number, y: number) => {
      const i = (y * width + x) * 3;
      return luma(data[i]!, data[i + 1]!, data[i + 2]!);
    };
    const step = (a: number, b: number) =>
      Array.from({ length: height }, (_, y) => Math.abs(at(a, y) - at(b, y))).reduce((n, v) => n + v, 0) / height;
    const usual = Array.from({ length: width - 1 }, (_, x) => step(x, x + 1)).reduce((n, v) => n + v, 0) / (width - 1);
    expect(step(width - 1, 0)).toBeLessThan(usual * 1.8);
    let sum = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) sum += at(x, y);
    expect(sum / (width * height)).toBeLessThan(55);
  });
});
