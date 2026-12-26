/** Checklist of the lenis-gsap skill: clock units, listener removal, global ticker settings restored. */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const unsubscribe = vi.fn();
const raf = vi.fn();
const stop = vi.fn();
const start = vi.fn();
const scrollTo = vi.fn();
vi.mock('lenis', () => ({
  default: class {
    destroy = vi.fn();
    raf = raf;
    on = vi.fn(() => unsubscribe);
    stop = stop;
    resize = vi.fn();
    start = start;
    scrollTo = scrollTo;
    scroll = 0;
    isScrolling = 'smooth';
  },
}));

import { gsap } from './gsap';
import { SmoothScroll } from './smoothScroll';

describe('SmoothScroll lifecycle', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('feeds Lenis milliseconds from the ticker seconds', () => {
    const add = vi.spyOn(gsap.ticker, 'add');
    const { unmount } = render(<SmoothScroll>x</SmoothScroll>);
    (add.mock.calls[0]![0] as (t: number) => void)(2);
    expect(raf).toHaveBeenCalledWith(2000);
    unmount();
  });

  it('removes the scroll listener and restores lag smoothing on unmount', () => {
    const lag = vi.spyOn(gsap.ticker, 'lagSmoothing');
    const { unmount } = render(<SmoothScroll>x</SmoothScroll>);
    expect(lag).toHaveBeenLastCalledWith(0);
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
    expect(lag).toHaveBeenLastCalledWith(500, 33);
  });

  const page = (
    <SmoothScroll>
      <a href="#there">go</a>
      <section id="there" tabIndex={-1}>
        there
      </section>
    </SmoothScroll>
  );

  it('jumps at once for a keyboard activation and glides for a pointer click', () => {
    const { unmount } = render(page);
    fireEvent.click(screen.getByText('go'), { detail: 0 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.any(Number), { immediate: true });
    scrollTo.mockClear();
    fireEvent.click(screen.getByText('go'), { detail: 1 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.any(Number), { immediate: false });
    unmount();
  });

  it.each(['keydown', 'wheel', 'touchstart'])('stops a glide on %s', (type) => {
    const { unmount } = render(page);
    fireEvent.click(screen.getByText('go'), { detail: 1 });
    window.dispatchEvent(new Event(type));
    expect(stop).toHaveBeenCalled();
    expect(start).toHaveBeenCalled();
    unmount();
  });
});
