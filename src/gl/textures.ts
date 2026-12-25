/**
 * Canvas-painted textures of the slice, so no image is downloaded: the cut face (dough rim, smooth
 * cream, the dough spiral), its roughness (matte dough, softer shine on cream), the crumbly dough of
 * the wall and the soft contact shadow. Colours are sampled by eye from the reference photographs.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { createLogger } from '../lib/logger';
import { rng } from './rng';
import { UV_HALF_HEIGHT, UV_HALF_WIDTH } from './sliceGeometry';
import { outlinePoints, spiralPoints, type Point } from './spiral';

const log = createLogger('textures');

const FACE_W = 1280;
const FACE_H = Math.round((FACE_W * UV_HALF_HEIGHT) / UV_HALF_WIDTH);
const PX = FACE_W / (2 * UV_HALF_WIDTH);
/** Thickness of the dough sheet on the cut face, in scene units. */
const DOUGH = 0.12;

interface FaceColours {
  dough: string;
  cream: [string, string];
  edge: string;
  crumbDark: string;
  crumbLight: string;
  light: string;
}

const COLOUR: FaceColours = {
  dough: '#341d17',
  cream: ['#faecd0', '#f0dab4'],
  edge: 'rgba(150, 105, 55, 0.35)',
  crumbDark: '#1f0f0b',
  crumbLight: '#6a4436',
  light: 'rgba(255, 250, 236, 0.9)',
};

/** Grey levels of the roughness map: white is matte. */
const ROUGH: FaceColours = {
  dough: '#f2f2f2',
  cream: ['#7a7a7a', '#8c8c8c'],
  edge: 'rgba(190, 190, 190, 0.5)',
  crumbDark: '#ffffff',
  crumbLight: '#c8c8c8',
  light: 'rgba(80, 80, 80, 0.8)',
};

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) log.warn('no 2d context: a texture stays blank');
  return { canvas, ctx };
}

function trace(ctx: CanvasRenderingContext2D, points: Point[], scale: number, close: boolean): void {
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = FACE_W / 2 + p.x * scale * PX;
    const y = FACE_H / 2 - p.y * scale * PX;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  if (close) ctx.closePath();
}

/** Small irregular dots around points of a path: the crumbly grain of the dough. */
function grain(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  points: Point[],
  scale: number,
  count: number,
  colours: FaceColours,
): void {
  for (let i = 0; i < count; i++) {
    const p = points[Math.floor(random() * points.length)]!;
    const x = FACE_W / 2 + p.x * scale * PX + (random() - 0.5) * DOUGH * PX;
    const y = FACE_H / 2 - p.y * scale * PX + (random() - 0.5) * DOUGH * PX;
    ctx.fillStyle = random() > 0.45 ? colours.crumbDark : colours.crumbLight;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFace(ctx: CanvasRenderingContext2D, colours: FaceColours): void {
  const random = rng(97);
  const outline = outlinePoints(256);
  const spiral = spiralPoints(900);
  ctx.fillStyle = colours.dough;
  ctx.fillRect(0, 0, FACE_W, FACE_H);

  const cream = ctx.createLinearGradient(0, 0, 0, FACE_H);
  cream.addColorStop(0, colours.cream[0]);
  cream.addColorStop(1, colours.cream[1]);
  trace(ctx, outline, 0.925, true);
  ctx.fillStyle = cream;
  ctx.fill();

  // The cream is not one flat tone: soft lighter and warmer patches, as a knife leaves them.
  for (let i = 0; i < 70; i++) {
    const p = spiral[Math.floor(random() * spiral.length)]!;
    const x = FACE_W / 2 + p.x * 0.88 * PX;
    const y = FACE_H / 2 - p.y * 0.82 * PX;
    const r = 14 + random() * 34;
    const patch = ctx.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, random() > 0.5 ? colours.light : colours.edge);
    patch.addColorStop(1, 'rgba(255, 244, 220, 0)');
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = patch;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // A warm edge first: the cream darkens where it meets the dough, which gives the layers depth.
  trace(ctx, spiral, 1, false);
  ctx.strokeStyle = colours.edge;
  ctx.lineWidth = (DOUGH + 0.045) * PX;
  ctx.stroke();
  trace(ctx, outline, 0.925, true);
  ctx.lineWidth = 0.04 * PX;
  ctx.stroke();

  // The sheet, in short runs of slightly different width, as hand-rolled dough is.
  ctx.strokeStyle = colours.dough;
  for (let i = 0; i < spiral.length - 1; i += 12) {
    trace(ctx, spiral.slice(i, i + 14), 1, false);
    ctx.lineWidth = (DOUGH + (random() - 0.5) * 0.022) * PX;
    ctx.stroke();
  }

  grain(ctx, random, spiral, 1, 1500, colours);
  grain(ctx, random, outline, 0.965, 700, colours);

  // A few tiny air bubbles in the cream.
  ctx.fillStyle = colours.edge;
  for (let i = 0; i < 46; i++) {
    const p = spiral[Math.floor(random() * spiral.length)]!;
    const f = 0.9 + random() * 0.02;
    ctx.beginPath();
    ctx.arc(FACE_W / 2 + p.x * f * PX, FACE_H / 2 - p.y * f * PX, 1 + random() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function faceTexture(colours: FaceColours): CanvasTexture {
  const { canvas, ctx } = canvas2d(FACE_W, FACE_H);
  if (ctx) paintFace(ctx, colours);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Colour of the cut face. */
export function faceColourTexture(): CanvasTexture {
  const texture = faceTexture(COLOUR);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Roughness (and relief) of the cut face. */
export function faceRoughTexture(): CanvasTexture {
  return faceTexture(ROUGH);
}

/** Matte, pitted dough for the wall; repeats around the slice. */
export function doughTexture(): CanvasTexture {
  const { canvas, ctx } = canvas2d(512, 128);
  if (ctx) {
    const random = rng(5);
    ctx.fillStyle = '#39201a';
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = random() > 0.4 ? 'rgba(18, 8, 5, 0.75)' : 'rgba(128, 84, 62, 0.55)';
      ctx.beginPath();
      ctx.arc(random() * 512, random() * 128, 0.5 + random() ** 3 * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

/** A soft warm ellipse under the slice. */
export function shadowTexture(): CanvasTexture {
  const { canvas, ctx } = canvas2d(256, 256);
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(105, 66, 28, 0.42)');
    g.addColorStop(0.55, 'rgba(105, 66, 28, 0.16)');
    g.addColorStop(1, 'rgba(105, 66, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new CanvasTexture(canvas);
}
