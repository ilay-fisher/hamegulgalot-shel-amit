/**
 * Canvas-painted textures of the slice, so no image is downloaded: the cut face (dough rim, smooth
 * cream, the dough spiral), its roughness (matte dough, softer shine on cream), the crumbly dough of
 * the wall and the soft contact shadow. Colours are sampled by eye from the reference photographs: near
 * black cocoa dough and pale ivory cream.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { createLogger } from '../lib/logger';
import { rng } from './rng';
import { UV_HALF_HEIGHT, UV_HALF_WIDTH } from './sliceGeometry';
import { outlinePoints, spiralPoints, type Point } from './spiral';

const log = createLogger('textures');

/** Thickness of the dough sheet on the cut face, in scene units. */
const DOUGH = 0.135;
/** The cream inside the outer sheet, as a share of the oval's half width and half height. */
const RIM_X = 0.94;
const RIM_Y = 0.86;

/** The canvas being painted: its size and its pixels per scene unit. */
interface Sheet {
  width: number;
  height: number;
  px: number;
}

interface FaceColours {
  dough: string;
  cream: [string, string];
  edge: string;
  crumbDark: string;
  crumbLight: string;
  light: string;
}

const COLOUR: FaceColours = {
  dough: '#271412',
  cream: ['#fff4da', '#fdeac8'],
  edge: 'rgba(182, 140, 105, 0.3)',
  crumbDark: '#140807',
  crumbLight: '#4a2a22',
  light: 'rgba(255, 253, 246, 0.95)',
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

type Scale = [x: number, y: number];
const WHOLE: Scale = [1, 1];
const RIM: Scale = [RIM_X, RIM_Y];

function trace(ctx: CanvasRenderingContext2D, sheet: Sheet, points: Point[], [sx, sy]: Scale, close: boolean): void {
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = sheet.width / 2 + p.x * sx * sheet.px;
    const y = sheet.height / 2 - p.y * sy * sheet.px;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  if (close) ctx.closePath();
}

/** Small irregular dots around points of a path: the crumbly grain of the dough. */
function grain(
  ctx: CanvasRenderingContext2D,
  sheet: Sheet,
  random: () => number,
  points: Point[],
  [sx, sy]: Scale,
  count: number,
  colours: FaceColours,
): void {
  const unit = sheet.width / 1280;
  for (let i = 0; i < count; i++) {
    const p = points[Math.floor(random() * points.length)]!;
    const x = sheet.width / 2 + p.x * sx * sheet.px + (random() - 0.5) * DOUGH * sheet.px * 1.15;
    const y = sheet.height / 2 - p.y * sy * sheet.px + (random() - 0.5) * DOUGH * sheet.px * 1.15;
    ctx.fillStyle = random() > 0.4 ? colours.crumbDark : colours.crumbLight;
    ctx.beginPath();
    ctx.arc(x, y, (0.8 + random() * 2.2) * unit, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFace(ctx: CanvasRenderingContext2D, sheet: Sheet, colours: FaceColours): void {
  const random = rng(97);
  const outline = outlinePoints(256);
  const spiral = spiralPoints(900);
  const unit = sheet.width / 1280;
  const midX = sheet.width / 2;
  const midY = sheet.height / 2;
  ctx.fillStyle = colours.dough;
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const cream = ctx.createLinearGradient(0, 0, 0, sheet.height);
  cream.addColorStop(0, colours.cream[0]);
  cream.addColorStop(1, colours.cream[1]);
  trace(ctx, sheet, outline, RIM, true);
  ctx.fillStyle = cream;
  ctx.fill();

  // The cream is not one flat tone: soft lighter and warmer patches, as a knife leaves them.
  for (let i = 0; i < 70; i++) {
    const p = spiral[Math.floor(random() * spiral.length)]!;
    const x = midX + p.x * 0.88 * sheet.px;
    const y = midY - p.y * 0.82 * sheet.px;
    const r = (14 + random() * 34) * unit;
    const patch = ctx.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, random() > 0.35 ? colours.light : colours.edge);
    patch.addColorStop(1, 'rgba(255, 248, 232, 0)');
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = patch;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // A soft edge first: the cream darkens where it meets the dough, which gives the layers depth.
  ctx.strokeStyle = colours.edge;
  trace(ctx, sheet, spiral, WHOLE, false);
  ctx.lineWidth = (DOUGH + 0.035) * sheet.px;
  ctx.stroke();
  trace(ctx, sheet, outline, RIM, true);
  ctx.lineWidth = 0.035 * sheet.px;
  ctx.stroke();

  // The sheet, in short runs of different width, as hand-rolled dough is.
  ctx.strokeStyle = colours.dough;
  for (let i = 0; i < spiral.length - 1; i += 12) {
    trace(ctx, sheet, spiral.slice(i, i + 14), WHOLE, false);
    ctx.lineWidth = (DOUGH + (random() - 0.5) * 0.035) * sheet.px;
    ctx.stroke();
  }

  grain(ctx, sheet, random, spiral, WHOLE, 1700, colours);
  grain(ctx, sheet, random, outline, [0.955, 0.93], 900, colours);

  // A few tiny air bubbles in the cream.
  ctx.fillStyle = colours.edge;
  for (let i = 0; i < 46; i++) {
    const p = spiral[Math.floor(random() * spiral.length)]!;
    const f = 0.9 + random() * 0.02;
    ctx.beginPath();
    ctx.arc(midX + p.x * f * sheet.px, midY - p.y * f * sheet.px, (1 + random() * 2.5) * unit, 0, Math.PI * 2);
    ctx.fill();
  }
}

function faceTexture(width: number, colours: FaceColours): CanvasTexture {
  const height = Math.round((width * UV_HALF_HEIGHT) / UV_HALF_WIDTH);
  const { canvas, ctx } = canvas2d(width, height);
  if (ctx) paintFace(ctx, { width, height, px: width / (2 * UV_HALF_WIDTH) }, colours);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Colour of the cut face, `width` pixels wide. */
export function faceColourTexture(width: number): CanvasTexture {
  const texture = faceTexture(width, COLOUR);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Roughness (and relief) of the cut face. */
export function faceRoughTexture(width: number): CanvasTexture {
  return faceTexture(width, ROUGH);
}

/** Matte, pitted dough for the wall; repeats around the slice. */
export function doughTexture(): CanvasTexture {
  const { canvas, ctx } = canvas2d(512, 128);
  if (ctx) {
    const random = rng(5);
    ctx.fillStyle = '#2a1714';
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = random() > 0.4 ? 'rgba(10, 4, 3, 0.8)' : 'rgba(96, 62, 50, 0.45)';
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
