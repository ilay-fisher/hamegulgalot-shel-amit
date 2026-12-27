// How `npm run media` writes: everything is built in a work folder outside public, so that a killed
// run never leaves a half-made folder for Vite to copy, and swapped in only at the end. What it
// replaces is moved aside first and put back if a move fails, or at the start of the next run. The
// making-of video is encoded again only when its source or settings change.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * Runs `build` on an empty folder and swaps it in as `dir`, together with each of `files`, for which
 * `build` gets a path to write to. A failed build or move changes nothing.
 */
export async function swapInto(dir, build, { work = `${dir}.work`, files = [], rename = renameSync } = {}) {
  const next = join(work, 'next');
  const staged = files.map((file, i) => join(work, `${i}-${basename(file)}`));
  const moves = [[next, dir], ...files.map((file, i) => [staged[i], file])];
  const aside = (i) => join(work, `old-${i}`);
  // A run killed between two moves left a target aside: it goes back before anything else.
  moves.forEach(([, target], i) => {
    if (!existsSync(target) && existsSync(aside(i))) renameSync(aside(i), target);
  });
  rmSync(work, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  const done = [];
  try {
    await build(next, staged);
    for (const [i, [from, target]] of moves.entries()) {
      mkdirSync(dirname(target), { recursive: true });
      if (existsSync(target)) {
        rename(target, aside(i));
        done.push([aside(i), target]);
      }
      rename(from, target);
      done.push([target, from]);
    }
  } catch (error) {
    for (const [from, to] of done.reverse()) renameSync(from, to);
    throw error;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** A key of everything the encode depends on: the bytes of the source and the ffmpeg settings. */
export function videoKey(source, settings) {
  return createHash('sha256').update(readFileSync(source)).update(JSON.stringify(settings)).digest('hex');
}
