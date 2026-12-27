// @vitest-environment node
/**
 * The processed media: every manifest entry exists on disk, comes from input/ and has COPY.md alt
 * text. The product pictures stand on the clean ground of DECISIONS D33.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { placedAlpha } from '../../scripts/media/compose.mjs';
import { PICTURES } from '../../scripts/media/pictures.mjs';

interface Entry {
  alt: string;
  source: string;
  width: number;
  height: number;
  files: { src: string; type: string; width: number }[];
  poster?: string;
}

const root = process.cwd();
const manifest = JSON.parse(
  readFileSync(join(root, 'public/media/manifest.json'), 'utf8'),
) as Record<string, Entry>;
const md = readFileSync(join(root, 'docs/COPY.md'), 'utf8');

describe('public/media/manifest.json', () => {
  it('has exactly the media the page uses: no glove, hero or second coffee picture (D33)', () => {
    expect(Object.keys(manifest).sort()).toEqual(
      ['box-top', 'box-top-2', 'boxes-1', 'boxes-2', 'coffee-1', 'process', 'process-slice', 'slice'],
    );
    const files = readdirSync(join(root, 'public/media'));
    expect(files.filter((f) => /^(glove|hero|coffee-2)/.test(f))).toEqual([]);
  });

  it.each([
    ['slice', 'photo-01'],
    ['boxes-1', 'photo-03'],
    ['boxes-2', 'photo-05'],
    ['box-top-2', 'photo-04'],
    ['box-top', 'photo-07'],
  ])('%s is made from %s', (id, photo) => {
    expect(manifest[id]?.source).toBe(`input/photos/${photo}.jpeg`);
  });

  it('gives the slice its own alt text, square', () => {
    expect(manifest.slice?.alt).toBe('פרוסת מגולגלת שוקולד עם ספירלה של קרם קינדר');
    expect(manifest.slice?.width).toBe(manifest.slice?.height);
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

  it('gives the top-down single boxes their own alt text', () => {
    for (const id of ['box-top', 'box-top-2']) {
      expect(manifest[id]!.alt, id).toBe('מגולגלות מסודרות בקופסה שקופה');
    }
  });

  it.each(['boxes-1', 'boxes-2'])('%s is as bright as its neighbours', async (id) => {
    const mean = async (entry: string) => {
      const jpg = manifest[entry]!.files.filter((f) => f.type === 'image/jpeg').at(-1)!;
      const [r, g, b] = (await sharp(join(root, 'public', jpg.src)).stats()).channels;
      return 0.2126 * r!.mean + 0.7152 * g!.mean + 0.0722 * b!.mean;
    };
    const [box, coffee] = await Promise.all([mean(id), mean('coffee-1')]);
    expect(box).toBeGreaterThan(coffee * 0.85);
  });

  // Warmth is measured on the product itself: on the clean ground (D33) a whole-picture mean is
  // mostly ground.
  it.each(['slice', 'boxes-1', 'boxes-2', 'box-top', 'box-top-2'])(
    '%s: the cream stays cream and the dough stays dark brown, alike in every picture',
    async (id) => {
      const jpg = manifest[id]!.files.filter((f) => f.type === 'image/jpeg').at(-1)!;
      const data = await sharp(join(root, 'public', jpg.src)).removeAlpha().raw().toBuffer();
      const cream: number[][] = [[], [], []];
      const dough: number[][] = [[], [], []];
      for (let i = 0; i < data.length; i += 3) {
        const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
        const light = 0.21 * r + 0.72 * g + 0.07 * b;
        const into = light > 150 && r - b > 35 && r - g < 50 ? cream : light > 15 && light < 80 ? dough : null;
        into?.forEach((channel, c) => channel.push(data[i + c]!));
      }
      const median = (v: number[]) => v.sort((x, y) => x - y)[v.length >> 1]!;
      const close = (got: number[][], want: number[]) =>
        got.forEach((channel, c) => expect(Math.abs(median(channel) - want[c]!)).toBeLessThanOrEqual(12));
      close(cream, [222, 197, 160]);
      close(dough, [59, 43, 37]);
    },
  );

  it('ships the video muted-ready as MP4 and WebM with a poster', () => {
    const v = manifest.process!;
    expect(v.files.map((f) => f.type).sort()).toEqual(['video/mp4', 'video/webm']);
    expect(v.poster).toMatch(/\.jpg$/);
  });
});

const NEW = ['slice', 'boxes-1', 'boxes-2', 'box-top', 'box-top-2'] as const;
/** The page ground, --p-bg. */
const PAGE = [244, 239, 229];
/** Corners where the product itself is: boxes-1 is cut by its own frame at the lower left. */
const PRODUCT_CORNERS: Record<string, string[]> = { 'boxes-1': ['bottom-left'] };

/** The lower right corner of boxes-1 lies in the right box's shadow. */
const SHADOWED = 40;
/** Raw RGB of a picture in public/. */
const pixels = async (file: string) =>
  sharp(join(root, 'public', file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const largestJpeg = (id: string) => manifest[id]!.files.filter((f) => f.type === 'image/jpeg').at(-1)!.src;

/** Counts pixels well outside the placed product that are dark or coloured like the old background. */
async function strays(file: string, id: keyof typeof PICTURES) {
  const [width, height] = PICTURES[id].canvas;
  const alpha = await placedAlpha(PICTURES[id]);
  // Grow the product by a few pixels: its own soft edge is not a stray.
  const near = await sharp(alpha, { raw: { width, height, channels: 1 } })
    .blur(3)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const { data, info } = await sharp(join(root, 'public', file))
    .resize(width, height)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    if (near[i]! > 0) continue;
    const [r, g, b] = [data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!];
    if (0.21 * r + 0.72 * g + 0.07 * b < 115 || r - b > 45) count++;
  }
  return count;
}

describe('the clean ground (D33)', () => {
  it.each(NEW)('%s: the corners are close to the page ground', async (id) => {
    const { data, info } = await pixels(largestJpeg(id));
    const corners = {
      'top-left': [4, 4],
      'top-right': [info.width - 5, 4],
      'bottom-left': [4, info.height - 5],
      'bottom-right': [info.width - 5, info.height - 5],
    };
    for (const [name, [x, y]] of Object.entries(corners)) {
      if (PRODUCT_CORNERS[id]?.includes(name)) continue;
      const i = (y! * info.width + x!) * 3;
      for (let c = 0; c < 3; c++) {
        const allowed = id === 'boxes-1' && name === 'bottom-right' ? SHADOWED : 30;
        expect(Math.abs(data[i + c]! - PAGE[c]!), `${id} ${name}`).toBeLessThanOrEqual(allowed);
      }
    }
  });

  it.each(NEW)('%s: nothing dark or brown outside the product', async (id) => {
    expect(await strays(largestJpeg(id), id)).toBe(0);
  });

  it('gives the share image the same clean slice, 1200x630', async () => {
    const { info } = await pixels('og.jpg');
    expect([info.width, info.height]).toEqual([1200, 630]);
    expect(await strays('og.jpg', 'og')).toBe(0);
  });
});

describe('file weights (bytes of the files D33 replaced, times 1.2; the slice at most the glove)', () => {
  const limits: Record<string, number[]> = {
    // [small avif, webp, jpg, large avif, webp, jpg]
    slice: [37963, 51752, 75950, 96100, 115358, 209881],
    'boxes-1': [29248, 51026, 67812, 59625, 90722, 138024],
    'boxes-2': [16534, 24518, 37981, 31099, 44529, 73983],
    'box-top': [33457, 54806, 61975, 72621, 102408, 135660],
    'box-top-2': [32625, 52636, 66822, 69458, 94704, 137775],
  };

  it.each(Object.entries(limits))('%s', (id, max) => {
    const sizes = manifest[id]!.files.map((f) => statSync(join(root, 'public', f.src)).size);
    sizes.forEach((size, i) => expect(size, manifest[id]!.files[i]!.src).toBeLessThanOrEqual(max[i]!));
  });
});

describe('media that D33 leaves alone', () => {
  it.each([
    ['coffee-1-480.avif', 'bf74e3dcaa9169d5fa4b2aa0362594ec1dc82e6b14b5f9a1b67f9727f851a88b'],
    ['coffee-1-480.jpg', '1fcebb74c042d436471dd47957c1a24e1696deede49a0fb231a4f74e5d1949df'],
    ['coffee-1-480.webp', '8b8463bd28c5e75724cf9b57de1fe5e16242db07ab753530bb99e045b890a98d'],
    ['coffee-1-768.avif', 'c1bff36705b785945d0b4f62929c21d960a9d106d35467aed29bf64491176a9d'],
    ['coffee-1-768.jpg', '340a97aa30340ab8e7069c68de920c73fff05b3d2643a21fb466bd34bc52d068'],
    ['coffee-1-768.webp', '16516d1c3d00a02548b854c56ae443720fade5cf4b1ca1eec8e9168ab92d1ae6'],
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
