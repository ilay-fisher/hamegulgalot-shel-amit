/** The memoised lazy loader retries after a failure. */
import { describe, expect, it, vi } from 'vitest';
import { lazyModule } from './lazyModule';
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
