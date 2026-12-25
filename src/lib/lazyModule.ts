/**
 * Lazy, memoised dynamic import, so first paint does not carry heavy code (three.js in WS1).
 * Ported from ilay-fisher-portfolio src/lib/lazyGl.ts and generalised: the portfolio's version is
 * tied to its OGL stage, which this project does not have. A failed import is logged and not cached.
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
