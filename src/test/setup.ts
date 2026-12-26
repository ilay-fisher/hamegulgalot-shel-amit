/** Vitest setup: jest-dom matchers, a matchMedia stub for GSAP, DOM cleanup. */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';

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
// ScrollTrigger keeps a 250ms interval that can fire after jsdom is torn down ("requestAnimationFrame
// is not defined"), which fails the whole run now and then.
afterAll(async () => {
  if (typeof window === 'undefined') return;
  // The project's module, so the plugin is registered and can be disabled.
  const { ScrollTrigger } = await import('../lib/gsap');
  ScrollTrigger.disable();
});
