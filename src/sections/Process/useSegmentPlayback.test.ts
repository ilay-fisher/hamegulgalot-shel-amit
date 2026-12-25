/** Step 2's playback (D22): the whole clip once from the start, with no polling loop. */
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSegmentPlayback } from './useSegmentPlayback';

function fakeVideo() {
  const video = document.createElement('video');
  video.play = vi.fn(() => Promise.resolve());
  video.pause = vi.fn();
  Object.defineProperty(video, 'readyState', { value: 4 });
  video.currentTime = 3;
  return video;
}

describe('useSegmentPlayback', () => {
  afterEach(() => vi.restoreAllMocks());

  it('plays from the start when it becomes active, pauses when it stops, without a rAF loop', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const video = fakeVideo();
    const ref = { current: video };
    const hook = renderHook(({ active }) => useSegmentPlayback(ref, active), {
      initialProps: { active: false },
    });
    expect(video.play).not.toHaveBeenCalled();
    hook.rerender({ active: true });
    await Promise.resolve();
    expect(video.currentTime).toBe(0);
    expect(video.play).toHaveBeenCalledTimes(1);
    hook.rerender({ active: false });
    expect(video.pause).toHaveBeenCalled();
    hook.rerender({ active: true });
    expect(video.play).toHaveBeenCalledTimes(2);
    expect(raf).not.toHaveBeenCalled();
  });
});
