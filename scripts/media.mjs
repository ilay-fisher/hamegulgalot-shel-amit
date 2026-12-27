// Turns the owner's originals into the site's media (R2, DECISIONS D4, D33): AVIF/WebP/JPEG at two
// widths, the share image public/og.jpg, and a muted MP4/WebM loop with poster. The product pictures
// are cut out with the committed masks and put on one clean ground (scripts/media/compose.mjs); the
// coffee and cutting-board pictures are tight crops with one warm grade.
// The originals are gitignored; point MEDIA_INPUT at the folder that holds photos/ and video/.
//   MEDIA_INPUT=/path/to/input npm run media
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { compose } from './media/compose.mjs';
import { PICTURES } from './media/pictures.mjs';

const input = resolve(process.env.MEDIA_INPUT ?? 'input');
const out = resolve('public/media');
const say = (msg) => process.stdout.write(`media: ${msg}\n`);

/** Alt texts, word for word from docs/COPY.md "Image alt texts". */
const ALT = {
  process: 'קרם קינדר נמרח על עלה של בצק שוקולד',
  coffee: 'שתי מגולגלות על צלחת ליד כוס קפה',
  boxes: 'מגולגלות ארוזות בקופסאות שקופות',
  singleBox: 'מגולגלות מסודרות בקופסה שקופה',
  slice: 'פרוסת מגולגלת שוקולד עם ספירלה של קרם קינדר',
  processSlice: 'מגולגלת שוקולד חתוכה לפרוסות על קרש חיתוך',
};

/**
 * In manifest order. `crop` is [left, top, width, height] in source pixels, widths never upscale it.
 * `composed` names a picture of scripts/media/pictures.mjs.
 */
const STILLS = {
  slice: { composed: 'slice', widths: [768, 960], alt: ALT.slice },
  // D22, step 3: the sliced log and a slice, without the gloved hand. The crop is 540px wide.
  'process-slice': { from: 'photo-01.jpeg', crop: [996, 905, 540, 675], widths: [480, 768], alt: ALT.processSlice },
  'coffee-1': { from: 'photo-09.jpeg', crop: [0, 20, 768, 960], widths: [480, 768], alt: ALT.coffee },
  // photo-08 and photo-10 are left out: the dark table turns those boxes teal and dim under any grade.
  'boxes-1': { composed: 'boxes-1', widths: [480, 768], alt: ALT.boxes },
  'boxes-2': { composed: 'boxes-2', widths: [480, 768], alt: ALT.boxes },
  'box-top': { composed: 'box-top', widths: [480, 768], alt: ALT.singleBox },
  'box-top-2': { composed: 'box-top-2', widths: [480, 768], alt: ALT.singleBox },
};

const VIDEO = { from: 'spread-landscape-1024x576.mp4', crop: 'crop=576:720:0:250', width: 576, height: 720 };
/** The same warm grade for the video as for the stills. */
const VIDEO_GRADE = 'eq=contrast=1.05:saturation=1.06,colorchannelmixer=rr=1.03:bb=0.95';

const grade = (img) =>
  img
    .modulate({ brightness: 1.01, saturation: 1.06 })
    .recomb([
      [1.03, 0, 0],
      [0, 1, 0],
      [0, 0, 0.95],
    ])
    .linear(1.05, -5);

const FORMATS = [
  ['avif', 'image/avif', 'avif', { quality: 55 }],
  ['webp', 'image/webp', 'webp', { quality: 76 }],
  ['jpg', 'image/jpeg', 'jpeg', { quality: 80, mozjpeg: true }],
];

/** A composed picture as a sharp image of its full canvas. */
async function composed(id) {
  const spec = PICTURES[id];
  const [width, height] = spec.canvas;
  const data = await compose(id, spec, join(input, 'photos', spec.from));
  return { from: spec.from, width, height, image: () => sharp(data, { raw: { width, height, channels: 3 } }) };
}

/** A graded crop of an original. */
function cropped({ from, crop: [left, top, width, height] }) {
  const source = join(input, 'photos', from);
  return { from, width, height, image: () => grade(sharp(source).rotate().extract({ left, top, width, height })) };
}

async function still(id, spec) {
  const { from, width, height, image } = spec.composed ? await composed(spec.composed) : cropped(spec);
  const files = [];
  for (const w of spec.widths) {
    const target = Math.min(w, width);
    for (const [ext, type, format, options] of FORMATS) {
      const src = `media/${id}-${target}.${ext}`;
      await image().resize(target).toFormat(format, options).toFile(join('public', src));
      files.push({ src, type, width: target });
    }
  }
  const largest = Math.max(...files.map((f) => f.width));
  return {
    source: `input/photos/${from}`,
    alt: spec.alt,
    width: largest,
    height: Math.round((largest * height) / width),
    files,
  };
}

function video() {
  const source = join(input, 'video', VIDEO.from);
  const ffmpeg = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
  const vf = `${VIDEO.crop},${VIDEO_GRADE},format=yuv420p`;
  const enc = (args, file) => ffmpeg(['-i', source, '-an', '-vf', vf, ...args, `public/media/${file}`]);
  enc(['-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0'], 'process.webm');
  enc(['-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-movflags', '+faststart'], 'process.mp4');
  ffmpeg(['-i', source, '-frames:v', '1', '-vf', `${VIDEO.crop},${VIDEO_GRADE}`, '-q:v', '4', 'public/media/process-poster.jpg']);
  return {
    source: `input/video/${VIDEO.from}`,
    alt: ALT.process,
    width: VIDEO.width,
    height: VIDEO.height,
    poster: 'media/process-poster.jpg',
    files: [
      { src: 'media/process.webm', type: 'video/webm', width: VIDEO.width },
      { src: 'media/process.mp4', type: 'video/mp4', width: VIDEO.width },
    ],
  };
}

if (!existsSync(join(input, 'photos'))) {
  process.stderr.write(`media: no photos/ under ${input}; set MEDIA_INPUT to the originals\n`);
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const manifest = {};
for (const [id, spec] of Object.entries(STILLS)) {
  manifest[id] = await still(id, spec);
  say(id);
}
await (await composed('og')).image().jpeg({ quality: 80, mozjpeg: true }).toFile('public/og.jpg');
say('og.jpg');
manifest.process = video();
say('process video');
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
