/** R5 performance: when the loop runs, how dense the canvas is, and WebGL2 detection. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cappedDpr,
  crumbScale,
  faceTextureWidth,
  isWebGLAvailable,
  scrollYaw,
  shadowHeight,
  shouldRun,
} from './stageLogic';

afterEach(() => vi.restoreAllMocks());

describe('shouldRun', () => {
  const on = { disposed: false, inView: true, tabVisible: true, dirty: true };
  it('runs only while alive, on screen, visible and with something to draw', () => {
    expect(shouldRun(on)).toBe(true);
    expect(shouldRun({ ...on, disposed: true })).toBe(false);
    expect(shouldRun({ ...on, inView: false })).toBe(false);
    expect(shouldRun({ ...on, tabVisible: false })).toBe(false);
    expect(shouldRun({ ...on, dirty: false })).toBe(false);
  });
});

describe('cappedDpr', () => {
  it('never exceeds 2', () => {
    expect(cappedDpr(3)).toBe(2);
    expect(cappedDpr(1.5)).toBe(1.5);
    expect(cappedDpr(0)).toBe(1);
  });
});

describe('isWebGLAvailable', () => {
  it('is false when no WebGL2 context can be made', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(isWebGLAvailable()).toBe(false);
  });
});

describe('scrollYaw', () => {
  it('turns the slice early: 20 degrees or more a quarter of the way', () => {
    expect(scrollYaw(0)).toBe(0);
    expect(scrollYaw(0.25)).toBeGreaterThanOrEqual(0.35);
    expect(scrollYaw(0.5)).toBeGreaterThan(scrollYaw(0.25));
    expect(scrollYaw(1)).toBeGreaterThanOrEqual(1.2);
    expect(scrollYaw(1)).toBeLessThanOrEqual(1.6);
    expect(scrollYaw(2)).toBe(scrollYaw(1));
  });
});

describe('faceTextureWidth', () => {
  it('is smaller below the desktop breakpoint', () => {
    expect(faceTextureWidth(390)).toBeLessThanOrEqual(768);
    expect(faceTextureWidth(1440)).toBe(1280);
  });
});

describe('small screens', () => {
  it('draws bigger crumbs, so they do not read as dust', () => {
    expect(crumbScale(390)).toBeGreaterThanOrEqual(1.5);
    expect(crumbScale(1440)).toBe(1);
  });

  it('keeps the contact shadow inside the canvas', () => {
    expect(shadowHeight(1.7, 3)).toBeCloseTo(-1.98);
    expect(shadowHeight(1.7, 2)).toBeCloseTo(-1.75);
  });
});
