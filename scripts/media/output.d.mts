/** Types of output.mjs, for the tests that import it. */

/**
 * Runs `build` on an empty folder and swaps it in as `dir`, together with each of `files`, for which
 * `build` gets a path to write to. A failed build or move changes nothing.
 */
export function swapInto(
  dir: string,
  build: (next: string, staged: string[]) => Promise<void>,
  options?: { work?: string; files?: string[]; rename?: (from: string, to: string) => void },
): Promise<void>;

/** A key of everything the video encode depends on: its source bytes and the ffmpeg settings. */
export function videoKey(source: string, settings: unknown): string;
