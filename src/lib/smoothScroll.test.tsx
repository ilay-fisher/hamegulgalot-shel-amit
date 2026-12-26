/** Smooth scroll provider: Lenis on the ticker, reduced motion, anchor focus. */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lenisInstances: {
  destroy: ReturnType<typeof vi.fn>;
  raf: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  scrollTo: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock('lenis', () => ({
  default: class {
    destroy = vi.fn();
    raf = vi.fn();
    on = vi.fn();
    stop = vi.fn();
    start = vi.fn();
    resize = vi.fn();
    scrollTo = vi.fn();
    constructor() {
      lenisInstances.push(this);
    }
  },
}));

import { jumpScroll, SmoothScroll } from './smoothScroll';
import { gsap } from './gsap';

function stubReduced(reduced: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: reduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe('SmoothScroll', () => {
  beforeEach(() => {
    lenisInstances.length = 0;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders children', () => {
    stubReduced(false);
    render(
      <SmoothScroll>
        <p>content</p>
      </SmoothScroll>,
    );
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('creates Lenis, drives it from the gsap ticker and destroys it on unmount', () => {
    stubReduced(false);
    const add = vi.spyOn(gsap.ticker, 'add');
    const remove = vi.spyOn(gsap.ticker, 'remove');
    const { unmount } = render(<SmoothScroll>x</SmoothScroll>);
    expect(lenisInstances).toHaveLength(1);
    expect(add).toHaveBeenCalledTimes(1);
    unmount();
    const tick = add.mock.calls[0]![0];
    expect(remove).toHaveBeenCalledWith(tick);
    expect(lenisInstances[0]!.destroy).toHaveBeenCalled();
  });

  it('does nothing under prefers-reduced-motion', () => {
    stubReduced(true);
    render(<SmoothScroll>x</SmoothScroll>);
    expect(lenisInstances).toHaveLength(0);
    expect(document.documentElement).toHaveClass('reduce-motion');
  });

  it('moves focus to an anchor target that can take it (skip link)', () => {
    stubReduced(true);
    render(
      <SmoothScroll>
        <a href="#top">skip</a>
        <main id="top" tabIndex={-1}>
          body
        </main>
      </SmoothScroll>,
    );
    window.scrollTo = vi.fn();
    fireEvent.click(screen.getByText('skip'));
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('jumpScroll ends a running glide, re-measures, then moves Lenis itself', () => {
    stubReduced(false);
    const native = vi.fn();
    window.scrollTo = native;
    const { unmount } = render(<SmoothScroll>x</SmoothScroll>);
    const lenis = lenisInstances[0]!;
    jumpScroll(1234);
    const order = [lenis.stop, lenis.start, lenis.resize, lenis.scrollTo].map(
      (f) => f.mock.invocationCallOrder[0]!,
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(lenis.scrollTo).toHaveBeenCalledWith(1234, { immediate: true, force: true });
    expect(native).not.toHaveBeenCalled();

    // Once the provider is gone there is no Lenis to keep in step.
    unmount();
    jumpScroll(10);
    expect(native).toHaveBeenCalledWith({ top: 10, behavior: 'instant' });
    expect(lenis.scrollTo).toHaveBeenCalledTimes(1);
  });
});
