/**
 * The pure rules of the process moment (DOM-free): which step the scroll position shows, and which
 * stretch of the video belongs to that step.
 *
 * The video is not scrubbed. Its encodes hold one keyframe (MP4) and two (WebM), so every seek would
 * decode from the start. Instead each step plays its own third forwards and rests on the last frame.
 */

/** How close to a stretch's start the playhead may be and still play on without a seek (seconds). */
const NEAR = 0.25;
/** How close to a stretch's end counts as already played (seconds). */
export const END_SLACK = 0.05;

/** The active step (0-based) at `progress` (0-1) through the held scroll of `count` equal steps. */
export function stepAt(progress: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor(progress * count)));
}

/** The `[from, to]` seconds of the video that step `step` of `count` plays. */
export function segmentOf(step: number, count: number, duration: number): [number, number] {
  return [(step * duration) / count, ((step + 1) * duration) / count];
}

/** Where to seek before playing `[from, to]`, or null when the playhead can simply play on. */
export function seekTarget(current: number, from: number, to: number): number | null {
  return current >= from - NEAR && current < to - END_SLACK ? null : from;
}

/** Where to put a playhead that ran past `to` before the pause took hold (busy device), or null. */
export function restAt(current: number, to: number): number | null {
  return current > to ? to - END_SLACK : null;
}
