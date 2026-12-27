/**
 * Puts a cut-out of the owner's photograph on the shared cream ground (DECISIONS D33). Nothing is
 * drawn or generated: product pixels come from the original, with one colour balance. Outside the
 * product there is only the ground and one soft shadow. Behind clear plastic the yellow worktop is
 * neutralised and the marked grout lines are closed from the pixels beside them.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MASKS } from './pictures.mjs';

/** The ground: close to the page's #f4efe5, a little deeper so the frame still reads as a picture. */
const GROUND = { near: [240, 235, 224], far: [231, 223, 208] };
/** The colours every picture's cream and chocolate are brought to, and how far. */
const CREAM = [222, 197, 160];
const CHOCOLATE = [57, 41, 35];
const BALANCE = 1;
/** One light for all pictures: a contact shadow and a wide soft one, both down and to the right. */
const SHADOWS = [
  { dx: 6, dy: 10, blur: 8, opacity: 0.34 },
  { dx: 16, dy: 30, blur: 32, opacity: 0.24 },
];
const SHADOW_COLOUR = [58, 38, 22];

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const smooth = (v, from, to) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const raw = (data, width, height, channels) => sharp(data, { raw: { width, height, channels } });

/** A committed mask as one byte per pixel, or null when the picture has none of that kind. */
async function readMask(name) {
  const file = join(MASKS, `${name}.png`);
  return existsSync(file) ? sharp(file).toColourspace('b-w').raw().toBuffer() : null;
}

/** Closes each marked grout line with a blend of the nearest unmarked pixels left and right of it. */
function closeLines(rgb, mask, width) {
  const source = Buffer.from(rgb);
  mask.forEach((m, i) => {
    if (!m) return;
    const x = i % width;
    let left = 1;
    let right = 1;
    while (left < 30 && x - left > 0 && mask[i - left]) left++;
    while (right < 30 && x + right < width - 1 && mask[i + right]) right++;
    for (let c = 0; c < 3; c++) {
      const fill = (source[(i - left) * 3 + c] * right + source[(i + right) * 3 + c] * left) / (left + right);
      rgb[i * 3 + c] = clamp(source[i * 3 + c] + (fill - source[i * 3 + c]) * (m / 255));
    }
  });
}

/**
 * The worktop seen through plastic loses its yellow and lifts towards the ground; its grain is
 * softened by a 5px median. Dark dough and colourless reflections are left as they are.
 */
async function cleanThrough(rgb, mask, width, height) {
  const median = await raw(rgb, width, height, 3).median(5).raw().toBuffer();
  mask.forEach((m, i) => {
    if (!m) return;
    const [r, g, b] = [median[i * 3], median[i * 3 + 1], median[i * 3 + 2]];
    const light = 0.21 * r + 0.72 * g + 0.07 * b;
    const weight = (m / 255) * smooth(light, 65, 120) * smooth(r - b, 14, 40);
    if (!weight) return;
    const lifted = light + Math.max(0, 228 - light) * 0.35;
    [1.022, 1, 0.952].forEach((tint, c) => {
      const from = rgb[i * 3 + c] + (median[i * 3 + c] - rgb[i * 3 + c]) * weight;
      rgb[i * 3 + c] = clamp(from + (lifted * tint - from) * weight * 0.9);
    });
  });
}

/**
 * Rolls seen through a box's side wall come out of the colour balance olive and orange. Their dark
 * pixels keep their lightness and take the hue of the shared chocolate, fading out towards mid tones.
 */
function brownWalls(rgb, mask) {
  const chocolate = 0.21 * CHOCOLATE[0] + 0.72 * CHOCOLATE[1] + 0.07 * CHOCOLATE[2];
  mask.forEach((m, i) => {
    if (!m) return;
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    const light = 0.21 * r + 0.72 * g + 0.07 * b;
    const weight = (m / 255) * (1 - smooth(light, 80, 125)) * smooth(r - b, 6, 24);
    if (!weight) return;
    CHOCOLATE.forEach((want, c) => {
      const target = light + ((want - chocolate) * Math.min(light, chocolate)) / chocolate;
      rgb[i * 3 + c] = clamp(rgb[i * 3 + c] + (target - rgb[i * 3 + c]) * weight);
    });
  });
}

/** Maps the picture's cream and chocolate onto the shared pair; highlights roll off instead of clipping. */
function balance(rgb, cream, chocolate) {
  const curves = [0, 1, 2].map((c) =>
    Uint8Array.from({ length: 256 }, (_, v) => {
      const mapped = ((v - chocolate[c]) * (CREAM[c] - CHOCOLATE[c])) / (cream[c] - chocolate[c]) + CHOCOLATE[c];
      const out = v + (mapped - v) * BALANCE;
      return clamp(out > 226 ? 226 + 29 * (1 - Math.exp(-(out - 226) / 29)) : out);
    }),
  );
  for (let i = 0; i < rgb.length; i++) rgb[i] = curves[i % 3][rgb[i]];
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
  const scale = spec.fit ? spec.fit * Math.min(cw / cut.width, ch / cut.height) : (spec.scale ?? 1);
  const size = [Math.round(cut.width * scale), Math.round(cut.height * scale)];
  const resized = async (data, channels) => {
    let img = raw(data, layers.width, layers.height, channels).extract(cut).resize(size[0], size[1], { fit: 'fill' });
    if (channels === 1) img = img.toColourspace('b-w');
    return img.raw().toBuffer();
  };
  const at = spec.fit
    ? [(cw - size[0]) / 2, (ch - size[1]) / 2]
    : spec.at
      ? spec.at({ canvas: spec.canvas, width: size[0], height: size[1], left: cut.left, top: cut.top })
      : [cut.left, cut.top];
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

/** The cream ground, lit from the upper left, with a fine fixed grain against banding. */
function ground(width, height) {
  const out = Buffer.alloc(width * height * 3);
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = Math.min(1, Math.hypot((x - width * 0.4) / width, (y - height * 0.32) / height) / 0.9) ** 1.4;
      seed = (seed * 48271) % 2147483647;
      const grain = (seed / 2147483647 - 0.5) * 1.6;
      for (let c = 0; c < 3; c++) {
        out[(y * width + x) * 3 + c] = clamp(GROUND.near[c] + (GROUND.far[c] - GROUND.near[c]) * t + grain);
      }
    }
  }
  return out;
}

/** The finished picture as raw RGB at canvas size. `id` names the masks; `original` is the photograph. */
export async function compose(id, spec, original) {
  const name = spec.mask ?? id;
  const [width, height] = spec.size;
  const rgb = await sharp(original).rotate().removeAlpha().raw().toBuffer();
  if (rgb.length !== width * height * 3) throw new Error(`${original}: expected ${width}x${height}`);
  const [alpha, through, lines] = await Promise.all(
    ['', '-through', '-line'].map((kind) => readMask(`${name}${kind}`)),
  );
  if (lines) closeLines(rgb, lines, width);
  if (spec.defringe) defringe(rgb, alpha, width);
  balance(rgb, spec.cream, spec.chocolate);
  // After the balance, so that the neutral it aims for is the neutral that is saved.
  if (through) await cleanThrough(rgb, through, width, height);
  if (through && spec.walls) brownWalls(rgb, through);

  const product = await place(spec, rgb, alpha);
  const [cw, ch] = spec.canvas;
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
