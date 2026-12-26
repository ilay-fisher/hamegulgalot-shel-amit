/** The memoised lazy loader retries after a failure, and the wait for the largest paint (D30). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLargestPaint } from '../test/largestPaint';
import { afterLargestPaint, lazyModule } from './lazyModule';
import { setLogLevel } from './logger';

describe('lazyModule', () => {
  it('imports once and hands every caller the same promise', async () => {
    const load = vi.fn(async () => ({ value: 1 }));
    const get = lazyModule('stage', load);
    expect(load).not.toHaveBeenCalled();
    const a = get();
    expect(get()).toBe(a);
    await expect(a).resolves.toEqual({ value: 1 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('logs a failed import and lets the next call try again', async () => {
    setLogLevel('error');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(2);
    const get = lazyModule('stage', load);
    await expect(get()).rejects.toThrow('offline');
    expect(spy).toHaveBeenCalled();
    await expect(get()).resolves.toBe(2);
    spy.mockRestore();
  });
});

describe('afterLargestPaint', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs once, a frame after the paint reports have been quiet', () => {
    const paint = fakeLargestPaint();
    const run = vi.fn();
    afterLargestPaint(run);
    expect(paint.options).toEqual({ type: 'largest-contentful-paint', buffered: true });
    vi.advanceTimersByTime(100);
    paint.report();
    vi.advanceTimersByTime(400);
    paint.report(); // a larger paint: the wait starts again
    vi.advanceTimersByTime(499);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(run).toHaveBeenCalledTimes(1);
    expect(paint.connected()).toBe(false);
    paint.report();
    vi.advanceTimersByTime(5000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nothing is reported', true],
    ['the browser cannot report paints', false],
  ])('runs after the time limit when %s', (_label, supported) => {
    fakeLargestPaint(supported);
    const run = vi.fn();
    afterLargestPaint(run);
    vi.advanceTimersByTime(999);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('never runs once cancelled, before or after a report', () => {
    const paint = fakeLargestPaint();
    const run = vi.fn();
    afterLargestPaint(run)();
    const cancel = afterLargestPaint(run);
    paint.report();
    cancel();
    vi.advanceTimersByTime(5000);
    expect(run).not.toHaveBeenCalled();
    expect(paint.connected()).toBe(false);
  });
});
