/** Types of output.mjs, for the tests that import it. */

/** Runs `build` on an empty folder beside `dir` and swaps it in; a failed build changes nothing. */
export function swapInto(dir: string, build: (next: string) => Promise<void>): Promise<void>;

/** A key of everything the video encode depends on: its source bytes and the ffmpeg settings. */
export function videoKey(source: string, settings: unknown): string;
