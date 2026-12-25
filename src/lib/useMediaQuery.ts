/** Follows a CSS media query from React. */
import { useSyncExternalStore } from 'react';

const read = (query: string) =>
  typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;

/** True while `query` matches; false where matchMedia does not exist. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = read(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => read(query)?.matches ?? false,
  );
}
