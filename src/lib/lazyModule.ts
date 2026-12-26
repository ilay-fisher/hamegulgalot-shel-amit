/**
 * Lazy, memoised dynamic import, so first paint does not carry heavy code (three.js in WS1).
 * Ported from ilay-fisher-portfolio src/lib/lazyGl.ts and generalised: the portfolio's version is
 * tied to its OGL stage, which this project does not have. A failed import is logged and not cached.
 * `afterLargestPaint` says when such a chunk may start loading without competing with the first paint
 * (D30).
 */
import { createLogger } from './logger';

const log = createLogger('lazy');

/**
 * Wraps `load` (usually `() => import('...')`). The first call starts the import; later calls get the
 * same promise. After a rejection the next call tries again.
 */
export function lazyModule<T>(name: string, load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = null;
      log.error(`could not load "${name}"`, error);
      throw error;
    });
    return pending;
  };
}

/** No report at all (or a browser that cannot report paints): go after this long. */
const PAINT_LIMIT_MS = 1000;
/** A report is only the largest paint so far; this long without a larger one ends the wait. */
const PAINT_QUIET_MS = 500;

/**
 * Calls `run` once, on the frame after the browser has reported the largest paint: after the reports of
 * a buffered `largest-contentful-paint` observer have been quiet for a moment (the first one is often a
 * small header link, with the headline still to come), or after a time limit when none arrive. Returns
 * a function that cancels the wait.
 */
export function afterLargestPaint(run: () => void): () => void {
  let observer: PerformanceObserver | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let frame = 0;
  const stop = () => {
    observer?.disconnect();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      observer?.disconnect();
      frame = requestAnimationFrame(() => run());
    }, ms);
  };
  wait(PAINT_LIMIT_MS);
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')) {
    observer = new PerformanceObserver(() => wait(PAINT_QUIET_MS));
    observer.observe({ type: 'largest-contentful-paint', buffered: true });
  }
  return stop;
}
