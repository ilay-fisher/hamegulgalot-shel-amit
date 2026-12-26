/** A stand-in for the browser's largest-contentful-paint observer; the test decides when it reports. */
import { vi } from 'vitest';

/** Replaces PerformanceObserver. `supported: false` is a browser without this entry type. */
export function fakeLargestPaint(supported = true) {
  const live = new Set<() => void>();
  const fake = {
    options: undefined as PerformanceObserverInit | undefined,
    /** Delivers one paint entry to every observer still connected. */
    report: () => live.forEach((deliver) => deliver()),
    connected: () => live.size > 0,
  };
  class FakeObserver {
    static supportedEntryTypes = supported ? ['largest-contentful-paint'] : ['resource'];
    private deliver: () => void;
    constructor(callback: () => void) {
      this.deliver = () => callback();
    }
    observe(options: PerformanceObserverInit) {
      fake.options = options;
      live.add(this.deliver);
    }
    disconnect() {
      live.delete(this.deliver);
    }
  }
  vi.stubGlobal('PerformanceObserver', FakeObserver);
  return fake;
}
