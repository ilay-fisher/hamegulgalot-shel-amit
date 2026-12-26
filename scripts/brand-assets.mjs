// Makes the favicon (SVG and PNG), the apple-touch-icon and the 1200x630 social image in public/ from
// the kit's ring mark, the colour tokens and the processed glove photograph. Run: node scripts/brand-assets.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const tokens = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name) => tokens.match(new RegExp(`${name}:\\s*([^;]+);`))[1].trim();
const accent = token('--p-accent');
const ground = token('--p-bg');

// The ring of the header's brand mark, read from the kit (never edited).
const kit = readFileSync('public/assets/system.css', 'utf8');
const ring = kit.match(/\.mark\[data-mark="ring"\][^\n]*?d='([^']+)'/)[1];
const mark = `<path fill="${accent}" fill-rule="evenodd" d="${ring}"/>`;
const svg = (viewBox, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${extra}${mark}</svg>\n`;

writeFileSync('public/favicon.svg', svg('0 0 24 24'));
await sharp(Buffer.from(svg('0 0 24 24')), { density: 300 }).resize(32, 32).png().toFile('public/favicon-32.png');
// iOS fills transparency with black, so this one has the cream ground and a margin.
const touch = svg('-6 -6 36 36', `<rect x="-6" y="-6" width="36" height="36" fill="${ground}"/>`);
await sharp(Buffer.from(touch), { density: 600 }).resize(180, 180).png().toFile('public/apple-touch-icon.png');

// The held slice and the sliced log; no text on the picture.
await sharp('public/media/glove-1440.jpg')
  .extract({ left: 0, top: 260, width: 1440, height: 756 })
  .resize(1200, 630)
  .jpeg({ quality: 80, mozjpeg: true })
  .toFile('public/og.jpg');

process.stdout.write('brand-assets: written to public/\n');
