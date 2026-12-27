// How `npm run media` writes: all into a fresh folder that replaces the old one only at the end, and
// the making-of video is encoded again only when its source or settings change.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';

/** Runs `build` on an empty folder beside `dir` and swaps it in; a failed build changes nothing. */
export async function swapInto(dir, build) {
  const next = `${dir}.next`;
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  try {
    await build(next);
  } catch (error) {
    rmSync(next, { recursive: true, force: true });
    throw error;
  }
  rmSync(dir, { recursive: true, force: true });
  renameSync(next, dir);
}

/** A key of everything the encode depends on: the bytes of the source and the ffmpeg settings. */
export function videoKey(source, settings) {
  return createHash('sha256').update(readFileSync(source)).update(JSON.stringify(settings)).digest('hex');
}
