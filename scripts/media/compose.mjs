/**
 * Puts a cut-out of the owner's photograph on the shared caramel ground (DECISIONS D34). Nothing is
 * drawn or generated: product pixels come from the original and are only toned and sharpened. The
 * steps, the same for every picture and free of randomness but for a seeded grain:
 *  1. balance: the measured cream and chocolate are mapped onto one shared pair;
 *  2. one white balance: each pixel is drawn towards the hue between that pair at its own lightness;
 *  3. the gaps between rolls are put in shadow; wood seen through a clear box takes the ground's tone;
 *  4. a light unsharp mask; then the cut-out is placed on the ground with one soft shadow.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MASKS } from './pictures.mjs';

/** The ground: caramel, lit softly from a little above the middle. */
const GROUND = { near: [226, 190, 146], far: [186, 140, 96] };
/** The colours every picture's cream and chocolate are brought to. */
const CREAM = [227, 202, 161];
const CHOCOLATE = [57, 37, 29];
const BALANCE = 0.85;
/** Where the soft toe and shoulder begin: no crushed black, no clipped white. */
const TOE = 40;
const SHOULDER = 222;
/** How far dark and light pixels are drawn towards the shared hue. */
const UNIFY = { dark: 0.85, light: 0.6 };
/** Clear plastic over a wooden table: the tone the wood takes, that of the ground behind it. */
const BEHIND = [202, 161, 116];
const SHARPEN = { sigma: 1, m1: 0.3, m2: 0.9 };
/** The shadow in the gaps between rolls. */
const GAP = [44, 28, 20];
/** One light for all pictures: a contact shadow and a wide soft one, both down and to the right. */
const SHADOWS = [
  { dx: 5, dy: 9, blur: 8, opacity: 0.45 },
  { dx: 16, dy: 32, blur: 34, opacity: 0.36 },
];
const SHADOW_COLOUR = [70, 42, 22];

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const smooth = (v, from, to) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const luma = (r, g, b) => 0.21 * r + 0.72 * g + 0.07 * b;
const raw = (data, width, height, channels) => sharp(data, { raw: { width, height, channels } });

/** A committed mask as one byte per pixel, or null when the picture has none of that kind. */
async function readMask(name) {
  const file = join(MASKS, `${name}.png`);
  return existsSync(file) ? sharp(file).toColourspace('b-w').raw().toBuffer() : null;
}

/** The soft toe: dark values approach black without reaching it. */
const lift = (v) => clamp(TOE * Math.exp((v - TOE) / TOE));

/** Maps the picture's cream and chocolate onto the shared pair; both ends roll off instead of clipping. */
function balance(rgb, cream, chocolate) {
  const curves = [0, 1, 2].map((c) =>
    Uint8Array.from({ length: 256 }, (_, v) => {
      const mapped = ((v - chocolate[c]) * (CREAM[c] - CHOCOLATE[c])) / (cream[c] - chocolate[c]) + CHOCOLATE[c];
      const out = v + (mapped - v) * BALANCE;
      if (out < TOE) return lift(out);
      return clamp(out > SHOULDER ? SHOULDER + (255 - SHOULDER) * (1 - Math.exp(-(out - SHOULDER) / (255 - SHOULDER))) : out);
    }),
  );
  for (let i = 0; i < rgb.length; i++) rgb[i] = curves[i % 3][rgb[i]];
}

/** The hue between chocolate and cream (towards white above it) at one lightness. */
function shared(light) {
  const dark = luma(...CHOCOLATE);
  const pale = luma(...CREAM);
  if (light <= dark) return CHOCOLATE.map((v) => (v * light) / dark);
  if (light <= pale) return CHOCOLATE.map((v, c) => v + ((CREAM[c] - v) * (light - dark)) / (pale - dark));
  return CREAM.map((v) => v + ((255 - v) * (light - pale)) / (255 - pale));
}

/** One white balance: no blue chocolate, no pink or yellow cream. The sticker keeps its own colour. */
function unify(rgb, sticker) {
  for (let i = 0; i < rgb.length / 3; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    const light = luma(r, g, b);
    const weight = (UNIFY.dark + (UNIFY.light - UNIFY.dark) * smooth(light, 60, 160)) * (1 - (sticker?.[i] ?? 0) / 255);
    shared(light).forEach((want, c) => {
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (want - rgb[i * 3 + c]) * weight);
    });
  }
}

/**
 * The gaps between rolls are drawn into one warm shadow that keeps a little of what is there: the
 * layer below must not read as a second product, and nothing turns black or olive.
 */
function shade(rgb, gap) {
  gap.forEach((m, i) => {
    for (let c = 0; c < 3; c++) {
      const soft = GAP[c] + (rgb[i * 3 + c] - GAP[c]) * 0.6;
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (soft - rgb[i * 3 + c]) * (m / 255));
    }
  });
}

/**
 * Wood seen through a clear box takes the tone of the ground, keeping its own light and shade and a
 * part of its grain. Rolls are outside the mask; dark shadow and bright reflections stay.
 */
async function seeThrough(rgb, original, mask, width, height) {
  const soft = await raw(original, width, height, 3).blur(5).raw().toBuffer();
  const mean = 105;
  mask.forEach((m, i) => {
    if (!m) return;
    const [r, g, b] = [original[i * 3], original[i * 3 + 1], original[i * 3 + 2]];
    const light = luma(r, g, b);
    const base = luma(soft[i * 3], soft[i * 3 + 1], soft[i * 3 + 2]);
    // The hue is read from the softened picture, so that compression blocks do not show as patches.
    const warmth = soft[i * 3] - soft[i * 3 + 2];
    const weight = (m / 255) * smooth(light, 30, 80) * (1 - smooth(light, 150, 220)) * smooth(warmth, 6, 40);
    BEHIND.forEach((tone, c) => {
      const want = tone + (base - mean) * 0.5 + (light - base) * 0.45;
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (want - rgb[i * 3 + c]) * weight * 0.9);
    });
  });
}

/** Darkens only the outermost pixels to the colour just inside them: no rim of the old background. */
function defringe(rgb, mask, width) {
  const source = Buffer.from(rgb);
  const reach = 5;
  const inside = (i) => {
    for (const step of [-3, 3, -3 * width, 3 * width, -2 * width - 2, 2 * width + 2]) {
      if (mask[i + step] !== 255) return false;
    }
    return mask[i] === 255;
  };
  mask.forEach((m, i) => {
    if (!m || inside(i)) return;
    const sum = [0, 0, 0];
    let count = 0;
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const j = i + y * width + x;
        if (mask[j] === undefined || !inside(j)) continue;
        for (let c = 0; c < 3; c++) sum[c] += source[j * 3 + c];
        count++;
      }
    }
    if (!count) return;
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.min(source[i * 3 + c], clamp(sum[c] / count + 12));
  });
}

/** Turns, trims to the mask, scales and places the cut-out. Returns canvas-sized colour and alpha. */
async function place(spec, rgb, alpha) {
  const [width, height] = spec.size;
  let layers = { alpha, rgb, width, height };
  if (spec.rotate) {
    const turn = async (data, channels) => {
      let img = raw(data, width, height, channels).rotate(spec.rotate, { background: '#000' });
      if (channels === 1) img = img.toColourspace('b-w');
      return img.raw().toBuffer({ resolveWithObject: true });
    };
    const a = await turn(alpha, 1);
    layers = { alpha: a.data, rgb: rgb && (await turn(rgb, 3)).data, width: a.info.width, height: a.info.height };
  }
  const box = { left: layers.width, top: layers.height, right: 0, bottom: 0 };
  layers.alpha.forEach((a, i) => {
    if (a < 8) return;
    const x = i % layers.width;
    const y = (i - x) / layers.width;
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x + 1);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y + 1);
  });
  const cut = { left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top };
  const [cw, ch] = spec.canvas;
  const scale = spec.fit * Math.min(cw / cut.width, ch / cut.height);
  const size = [Math.round(cut.width * scale), Math.round(cut.height * scale)];
  const resized = async (data, channels) => {
    let img = raw(data, layers.width, layers.height, channels).extract(cut).resize(size[0], size[1], { fit: 'fill' });
    if (channels === 1) img = img.toColourspace('b-w');
    return img.raw().toBuffer();
  };
  // `anchor: 'bottom'` lays the edge that the photograph cut off on the edge of the frame.
  const at = [(cw - size[0]) / 2, spec.anchor === 'bottom' ? ch - size[1] : (ch - size[1]) / 2];
  const [x0, y0] = at.map(Math.round);
  const paste = (data, channels) => {
    const out = Buffer.alloc(cw * ch * channels);
    for (let y = Math.max(0, -y0); y < Math.min(size[1], ch - y0); y++) {
      const from = Math.max(0, -x0);
      const to = Math.min(size[0], cw - x0);
      data.copy(out, ((y + y0) * cw + x0 + from) * channels, (y * size[0] + from) * channels, (y * size[0] + to) * channels);
    }
    return out;
  };
  return {
    alpha: paste(await resized(layers.alpha, 1), 1),
    rgb: layers.rgb && paste(await resized(layers.rgb, 3), 3),
  };
}

/** Where the product stands on the canvas (255 inside). Needs only the committed mask. */
export async function placedAlpha(spec) {
  return (await place(spec, null, await readMask(spec.mask))).alpha;
}

/** The ground: a radial fall of caramel with a fine fixed grain against banding. */
function ground(width, height) {
  const out = Buffer.alloc(width * height * 3);
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x / width - 0.5, (y / height - 0.44) * 1.1) / 0.8;
      const t = Math.min(1, d) ** 1.3;
      seed = (seed * 48271) % 2147483647;
      const grain = (seed / 2147483647 - 0.5) * 3;
      for (let c = 0; c < 3; c++) {
        out[(y * width + x) * 3 + c] = clamp(GROUND.near[c] + (GROUND.far[c] - GROUND.near[c]) * t + grain);
      }
    }
  }
  return out;
}

/** The cut-out on the ground, over its two shadows. */
async function onGround([cw, ch], product) {
  const out = ground(cw, ch);
  const unit = Math.min(cw, ch) / 768;
  for (const { dx, dy, blur, opacity } of SHADOWS) {
    const soft = await raw(product.alpha, cw, ch, 1).blur(blur * unit).toColourspace('b-w').raw().toBuffer();
    const [ox, oy] = [Math.round(dx * unit), Math.round(dy * unit)];
    // Sampling is clamped to the canvas: a box cut by the frame casts its shadow up to the frame.
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const a = (soft[Math.max(0, y - oy) * cw + Math.max(0, x - ox)] / 255) * opacity;
        const i = (y * cw + x) * 3;
        for (let c = 0; c < 3; c++) out[i + c] = clamp(out[i + c] * (1 - a) + SHADOW_COLOUR[c] * a);
      }
    }
  }
  product.alpha.forEach((a, i) => {
    if (!a) return;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = clamp(out[i * 3 + c] + (product.rgb[i * 3 + c] - out[i * 3 + c]) * (a / 255));
  });
  return out;
}

/** Raw RGB of a picture's whole canvas, composed from its original and the committed masks. */
export async function compose(id, spec, originalPath) {
  const [width, height] = spec.size;
  const original = await sharp(originalPath).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer();
  if (original.length !== width * height * 3) throw new Error(`${originalPath}: expected ${width}x${height}`);
  const rgb = Buffer.from(original);
  const alpha = await readMask(spec.mask);
  if (!alpha) throw new Error(`no mask for ${id}`);
  const [gap, through, sticker] = await Promise.all(
    ['gap', 'through', 'sticker'].map((kind) => readMask(`${spec.mask}-${kind}`)),
  );
  defringe(rgb, alpha, width);
  balance(rgb, spec.cream, spec.chocolate);
  unify(rgb, sticker);
  if (gap) shade(rgb, gap);
  if (through) await seeThrough(rgb, original, through, width, height);
  const sharpened = await raw(rgb, width, height, 3).sharpen(SHARPEN).raw().toBuffer();
  // The unsharp mask undershoots beside cream; the darkest values are rolled off again.
  for (let i = 0; i < sharpened.length; i++) if (sharpened[i] < TOE) sharpened[i] = lift(sharpened[i]);
  return onGround(spec.canvas, await place(spec, sharpened, alpha));
}
