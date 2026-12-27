/**
 * Puts a cut-out of the owner's photograph on the shared caramel ground (DECISIONS D34). Nothing is
 * drawn or generated: product pixels come from the original and are only toned and sharpened. The
 * steps, the same for every picture and free of randomness but for a seeded grain:
 *  1. balance: the measured cream and chocolate are mapped onto one shared pair;
 *  2. a cool (blue or green) cast is taken out; warmer pixels stay as they are;
 *  3. what is seen through a clear box is blended to the ground's tone;
 *  4. a light unsharp mask; then the cut-out is placed on the ground with one soft shadow.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MASKS } from './pictures.mjs';

/** The ground: caramel, lit softly from a little above the middle. */
const GROUND = { near: [226, 190, 146], far: [186, 140, 96] };
/** The colours every picture's cream and chocolate are brought to: warm ivory and dark brown. */
const CREAM = [238, 216, 178];
const CHOCOLATE = [46, 28, 20];
/** The coolest a warm light leaves a pixel: green against red, blue against green; dark and lit. */
const WARMEST = { dark: [0.82, 0.86], lit: [0.925, 0.855] };
/** Where the soft toe and shoulder begin: no crushed black, no clipped white. */
const TOE = 40;
const SHOULDER = 232;
/** Clear plastic over a wooden table: the tone the wood takes, that of the ground behind it. */
const BEHIND = [202, 161, 116];
const WOOD = [213, 173, 128];
const SHARPEN = { sigma: 1, m1: 0.3, m2: 0.9 };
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
const lift = (v, toe = TOE) => clamp(toe * Math.exp((v - toe) / toe));

/** Maps the picture's cream and chocolate onto the shared pair; both ends roll off instead of clipping. */
function balance(rgb, cream, chocolate) {
  const curves = [0, 1, 2].map((c) =>
    Uint8Array.from({ length: 256 }, (_, v) => {
      const mapped = ((v - chocolate[c]) * (CREAM[c] - CHOCOLATE[c])) / (cream[c] - chocolate[c]) + CHOCOLATE[c];
      if (mapped < TOE) return lift(mapped);
      const room = 255 - SHOULDER;
      return clamp(mapped > SHOULDER ? SHOULDER + room * (1 - Math.exp(-(mapped - SHOULDER) / room)) : mapped);
    }),
  );
  for (let i = 0; i < rgb.length; i++) rgb[i] = curves[i % 3][rgb[i]];
}

/**
 * Takes out a cool cast only: where green or blue stand higher than a warm light leaves them, they
 * are lowered. Warmer pixels are not touched, so the variation inside a roll stays. The sticker keeps
 * its own white.
 */
function warm(rgb, sticker) {
  for (let i = 0; i < rgb.length / 3; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    const t = smooth(luma(r, g, b), 60, 170);
    const [toRed, toGreen] = [0, 1].map((k) => WARMEST.dark[k] + (WARMEST.lit[k] - WARMEST.dark[k]) * t);
    const keep = (sticker?.[i] ?? 0) / 255;
    const green = Math.min(g, r * toRed);
    const blue = Math.min(b, green * toGreen);
    rgb[i * 3 + 1] = clamp(green + (g - green) * keep);
    rgb[i * 3 + 2] = clamp(blue + (b - blue) * keep);
  }
}

/** The white of the sticker's paper. */
const PAPER = [242, 241, 236];

/** The sticker is printed paper: it takes the photograph's own colours, levelled so it reads white. */
function paper(rgb, original, sticker) {
  const lit = [0, 1, 2].map((c) => {
    const values = [];
    sticker.forEach((m, i) => {
      if (m === 255 && luma(original[i * 3], original[i * 3 + 1], original[i * 3 + 2]) > 130) values.push(original[i * 3 + c]);
    });
    return values.sort((a, b) => a - b)[values.length >> 1];
  });
  sticker.forEach((m, i) => {
    for (let c = 0; c < 3; c++) {
      const v = Math.min(250, (original[i * 3 + c] * PAPER[c]) / lit[c]);
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (v - rgb[i * 3 + c]) * (m / 255));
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

/**
 * Where the table shows through, the grain and the seams give way to the tone of the ground. What is
 * brighter than its surroundings (rim and reflections on the plastic) stays on top.
 */
async function clearWood(rgb, original, mask, width, height) {
  const soft = await raw(original, width, height, 3).blur(6).raw().toBuffer();
  const before = Buffer.from(rgb);
  const around = await raw(before, width, height, 3).blur(6).raw().toBuffer();
  mask.forEach((m, i) => {
    if (!m) return;
    const light = luma(before[i * 3], before[i * 3 + 1], before[i * 3 + 2]);
    // The threshold keeps the faint lines of the seams out; reflections are far brighter.
    const gleam = Math.max(0, light - luma(around[i * 3], around[i * 3 + 1], around[i * 3 + 2]) - 7);
    const shade = (luma(soft[i * 3], soft[i * 3 + 1], soft[i * 3 + 2]) - 120) * 0.12;
    WOOD.forEach((tone, c) => {
      const want = tone + shade + gleam * 1.1;
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (want - rgb[i * 3 + c]) * (m / 255));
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

/** A mask in original pixels, carried to the canvas exactly as the picture's cut-out is. */
export async function placedMask(spec, mask) {
  const rgb = Buffer.alloc(mask.length * 3);
  mask.forEach((v, i) => rgb.fill(v, i * 3, i * 3 + 3));
  const placed = await place(spec, rgb, await readMask(spec.mask));
  return Buffer.from(placed.rgb.filter((_, i) => i % 3 === 0));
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
  const [through, sticker, wood] = await Promise.all(
    ['through', 'sticker', 'wood'].map((kind) => readMask(`${spec.mask}-${kind}`)),
  );
  defringe(rgb, alpha, width);
  balance(rgb, spec.cream, spec.chocolate);
  warm(rgb, sticker);
  if (sticker) paper(rgb, original, sticker);
  if (through) await seeThrough(rgb, original, through, width, height);
  if (wood) await clearWood(rgb, original, wood, width, height);
  const sharpened = await raw(rgb, width, height, 3).sharpen(spec.sharpen ?? SHARPEN).raw().toBuffer();
  // The unsharp mask undershoots beside cream; the darkest values are rolled off again.
  for (let i = 0; i < sharpened.length; i++) {
    const toe = spec.toe ?? TOE;
    if (sharpened[i] < toe) sharpened[i] = lift(sharpened[i], toe);
  }
  return onGround(spec.canvas, await place(spec, sharpened, alpha));
}
