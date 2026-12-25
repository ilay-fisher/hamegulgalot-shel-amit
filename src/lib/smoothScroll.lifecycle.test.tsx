/** Checklist of the lenis-gsap skill: clock units, listener removal, global ticker settings restored. */
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const unsubscribe = vi.fn();
const raf = vi.fn();
vi.mock('lenis', () => ({
  default: class {
    destroy = vi.fn();
    raf = raf;
    on = vi.fn(() => unsubscribe);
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
});
