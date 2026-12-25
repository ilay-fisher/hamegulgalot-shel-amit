/** Vitest setup: jest-dom matchers, a matchMedia stub for GSAP, DOM cleanup. */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no matchMedia; GSAP's ScrollTrigger needs one at import time.
// Specs marked `@vitest-environment node` (they read files) have no window.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    }) as MediaQueryList;
}

afterEach(() => cleanup());
