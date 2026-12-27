// Turns the owner's originals into the site's media (R2, DECISIONS D4, D34): AVIF/WebP/JPEG at two
// widths, the share image public/og.jpg, and a muted MP4/WebM loop with poster. The product pictures
// are cut out with the committed masks and put on the caramel ground (scripts/media/compose.mjs); the
// coffee and cutting-board pictures are tight crops with one warm grade. The textures and outline of
// the 3D roll come from the same originals (scripts/media/roll.mjs, D39).
// The originals are gitignored; point MEDIA_INPUT at the folder that holds photos/ and video/.
//   MEDIA_INPUT=/path/to/input npm run media
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { compose } from './media/compose.mjs';
import { swapInto, videoKey } from './media/output.mjs';
import { PICTURES } from './media/pictures.mjs';
import { roll } from './media/roll.mjs';

const input = resolve(process.env.MEDIA_INPUT ?? 'input');
const out = resolve('public/media');
const say = (msg) => process.stdout.write(`media: ${msg}\n`);

/** Alt texts, word for word from docs/COPY.md "Image alt texts". */
const ALT = {
  process: 'קרם קינדר נמרח על עלה של בצק שוקולד',
  coffee: 'שתי פרוסות מגולגלת על צלחת קטנה ליד כוס קפה',
  rolls: 'פרוסות מגולגלת שוקולד עם ספירלות של קרם קינדר',
  singleBox: 'פרוסות מגולגלת בקופסה שקופה עם מדבקת Hand Made',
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
  'coffee-1': { from: 'photo-09.jpeg', crop: [0, 20, 768, 960], widths: [480, 768], alt: ALT.coffee, enhance: true },
  // The rolls without a box, for the hero still and the large Boxes picture; one closed box beside it.
  rolls: { composed: 'rolls', widths: [480, 768], alt: ALT.rolls },
  'rolls-2': { composed: 'rolls-2', widths: [640, 960], alt: ALT.rolls },
  box: { composed: 'box', widths: [480, 960], alt: ALT.singleBox },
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

/** A light lift of contrast and detail: no noise removal, so the wood keeps its grain. */
const enhance = (img) => img.linear(1.04, -4).sharpen({ sigma: 0.8, m1: 0.2, m2: 0.7 });

/** A graded crop of an original, `enhance`d when the picture asks for it. */
async function cropped({ from, crop: [left, top, width, height], enhance: lift }) {
  const source = join(input, 'photos', from);
  const graded = () => grade(sharp(source).rotate().extract({ left, top, width, height }));
  if (!lift) return { from, width, height, image: graded };
  // A second pass: sharp keeps only one `linear` per pipeline.
  const data = await enhance(sharp(await graded().raw().toBuffer(), { raw: { width, height, channels: 3 } }))
    .raw()
    .toBuffer();
  return { from, width, height, image: () => sharp(data, { raw: { width, height, channels: 3 } }) };
}

async function still(dir, id, spec) {
  const { from, width, height, image } = spec.composed ? await composed(spec.composed) : await cropped(spec);
  const files = [];
  for (const w of spec.widths) {
    const target = Math.min(w, width);
    for (const [ext, type, format, options] of FORMATS) {
      const name = `${id}-${target}.${ext}`;
      await image().resize(target).toFormat(format, options).toFile(join(dir, name));
      files.push({ src: `media/${name}`, type, width: target });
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

/** The ffmpeg settings of the three making-of files. */
const ENCODES = {
  'process.webm': ['-an', '-vf', `${VIDEO.crop},${VIDEO_GRADE},format=yuv420p`, '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0'],
  'process.mp4': ['-an', '-vf', `${VIDEO.crop},${VIDEO_GRADE},format=yuv420p`, '-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-movflags', '+faststart'],
  'process-poster.jpg': ['-frames:v', '1', '-vf', `${VIDEO.crop},${VIDEO_GRADE}`, '-q:v', '4'],
};

/** Encoders differ by a few bytes from run to run, so files made from the same key are kept. */
function video(dir) {
  const source = join(input, 'video', VIDEO.from);
  const made = videoKey(source, ENCODES);
  const manifest = join(out, 'manifest.json');
  const same = existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')).process?.made === made;
  for (const [file, args] of Object.entries(ENCODES)) {
    if (same && existsSync(join(out, file))) copyFileSync(join(out, file), join(dir, file));
    else execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, ...args, join(dir, file)], { stdio: 'inherit' });
  }
  return {
    source: `input/video/${VIDEO.from}`,
    alt: ALT.process,
    width: VIDEO.width,
    height: VIDEO.height,
    poster: 'media/process-poster.jpg',
    made,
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
// Both are built outside public and swapped in together at the end.
await swapInto(
  out,
  async (dir, [og, outline]) => {
    const manifest = {};
    for (const [id, spec] of Object.entries(STILLS)) {
      manifest[id] = await still(dir, id, spec);
      say(id);
    }
    await (await composed('og')).image().jpeg({ quality: 80, mozjpeg: true }).toFile(og);
    say('og.jpg');
    await roll(join(input, 'photos'), dir, outline);
    say('3D roll textures');
    manifest.process = video(dir);
    say('process video');
    writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  },
  { work: resolve('.media-work'), files: [resolve('public/og.jpg'), resolve('src/gl/rollOutline.ts')] },
);
