// Turns the owner's originals into the site's media (R2, DECISIONS D4): one tight crop per picture,
// one warm grade for all of them, AVIF/WebP/JPEG at two widths, and a muted MP4/WebM loop with poster.
// The originals are gitignored; point MEDIA_INPUT at the folder that holds photos/ and video/.
//   MEDIA_INPUT=/path/to/input npm run media
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const input = resolve(process.env.MEDIA_INPUT ?? 'input');
const out = resolve('public/media');
const say = (msg) => process.stdout.write(`media: ${msg}\n`);

/** Alt texts, word for word from docs/COPY.md "Image alt texts". */
const ALT = {
  hero: 'פרוסת מגולגלת שוקולד עם ספירלה של קרם קינדר',
  process: 'קרם קינדר נמרח על עלה של בצק שוקולד',
  coffee: 'שתי מגולגלות על צלחת ליד כוס קפה',
  boxes: 'מגולגלות ארוזות בקופסאות שקופות',
  singleBox: 'מגולגלות מסודרות בקופסה שקופה',
  glove: 'יד בכפפה מחזיקה פרוסת מגולגלת מעל קרש חיתוך',
  processSlice: 'מגולגלת שוקולד חתוכה לפרוסות על קרש חיתוך',
};

/** `crop` is [left, top, width, height] in source pixels; widths never upscale the crop. */
const STILLS = {
  hero: { from: 'photo-01.jpeg', crop: [40, 450, 1460, 1598], widths: [720, 1440], alt: ALT.hero },
  glove: { from: 'photo-01.jpeg', crop: [0, 450, 1538, 1538], widths: [768, 1440], alt: ALT.glove },
  // D22, step 3: the sliced log and a slice, without the gloved hand. The crop is 540px wide.
  'process-slice': { from: 'photo-01.jpeg', crop: [996, 905, 540, 675], widths: [480, 768], alt: ALT.processSlice },
  'coffee-1': { from: 'photo-09.jpeg', crop: [0, 20, 768, 960], widths: [480, 768], alt: ALT.coffee },
  'coffee-2': { from: 'photo-11.jpeg', crop: [0, 30, 768, 960], widths: [480, 768], alt: ALT.coffee },
  // photo-08 and photo-10 are left out: the dark table turns those boxes teal and dim under any grade.
  'boxes-1': { from: 'photo-03.jpeg', crop: [0, 0, 768, 1024], widths: [480, 768], alt: ALT.boxes },
  'boxes-2': { from: 'photo-02.jpeg', crop: [0, 0, 768, 960], widths: [480, 768], alt: ALT.boxes },
  'box-top': { from: 'photo-07.jpeg', crop: [0, 60, 768, 880], widths: [480, 768], alt: ALT.singleBox },
  'box-top-2': { from: 'photo-04.jpeg', crop: [0, 0, 768, 1024], widths: [480, 768], alt: ALT.singleBox },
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

async function still(id, spec) {
  const [left, top, width, height] = spec.crop;
  const source = join(input, 'photos', spec.from);
  const files = [];
  for (const w of spec.widths) {
    const target = Math.min(w, width);
    for (const [ext, type, format, options] of FORMATS) {
      const src = `media/${id}-${target}.${ext}`;
      const img = sharp(source).rotate().extract({ left, top, width, height }).resize(target);
      await grade(img).toFormat(format, options).toFile(join('public', src));
      files.push({ src, type, width: target });
    }
  }
  const largest = Math.max(...files.map((f) => f.width));
  return {
    source: `input/photos/${spec.from}`,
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
manifest.process = video();
say('process video');
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
