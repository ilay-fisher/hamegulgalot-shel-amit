/** R5 performance: when the loop runs, how dense the canvas is, and WebGL2 detection. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cappedDpr, isWebGLAvailable, shouldRun } from './stageLogic';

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
