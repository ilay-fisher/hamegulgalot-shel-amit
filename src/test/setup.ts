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
// ScrollTrigger starts 250ms intervals that can fire after jsdom is torn down ("requestAnimationFrame
// is not defined"), which fails the whole run now and then. Every interval a test file starts is
// cleared when the file is done.
const intervals: ReturnType<typeof setInterval>[] = [];
const startInterval = globalThis.setInterval;
globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
  const id = startInterval(...args);
  intervals.push(id);
  return id;
}) as typeof setInterval;
afterAll(() => intervals.splice(0).forEach((id) => clearInterval(id)));
