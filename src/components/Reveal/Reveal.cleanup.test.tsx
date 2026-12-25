/** Unmounting leaves no trigger or observer behind, and a switch to reduced motion reverts the tween. */
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScrollTrigger } from '../../lib/gsap';
import { Reveal } from './Reveal';

const disconnect = vi.fn();
let listener: (() => void) | undefined;
let reducedNow = false;

function stubEnvironment() {
  // Far below the fold, so the once-only triggers stay alive instead of firing at mount.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 5000, 100, 40),
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = disconnect;
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return reducedNow;
    },
    addEventListener: (_: string, cb: () => void) => (listener = cb),
    removeEventListener: () => {},
  }));
}

describe('Reveal cleanup', () => {
  afterEach(() => {
    reducedNow = false;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    disconnect.mockClear();
  });

  it('kills its ScrollTrigger and the shared layout observer on unmount', () => {
    stubEnvironment();
    const { unmount } = render(
      <>
        <Reveal>a</Reveal>
        <Reveal>b</Reveal>
      </>,
    );
    expect(ScrollTrigger.getAll()).toHaveLength(2);
    unmount();
    expect(ScrollTrigger.getAll()).toHaveLength(0);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('shows the content when the visitor turns reduced motion on', () => {
    stubEnvironment();
    render(<Reveal>c</Reveal>);
    const el = screen.getByText('c');
    expect(el.style.opacity).toBe('0');
    act(() => {
      reducedNow = true;
      listener?.();
    });
    expect(el.style.opacity).not.toBe('0');
    expect(ScrollTrigger.getAll()).toHaveLength(0);
  });
});
