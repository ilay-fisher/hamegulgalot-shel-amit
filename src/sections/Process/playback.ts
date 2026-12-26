/** The pure rule of the process moment (DOM-free): which step the scroll position shows. */

/** The active step (0-based) at `progress` (0-1) through the held scroll of `count` equal steps. */
export function stepAt(progress: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor(progress * count)));
}
