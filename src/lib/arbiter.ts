/**
 * Ported from surf_site src/motion/arbiter.ts.
 *
 * "One loud motion on screen at a time." DOM-free decision for which self-playing moment may run.
 *
 * Loud means motion that plays BY ITSELF (here: the 3D roll, a scroll moment, the process video).
 * Quiet motion (entrances, reveals) and anything the visitor does is not arbitrated and never blocked.
 *
 * Rules, in order:
 *  1. Only candidates that want to play AND are in view compete.
 *  2. A user-driven candidate (started by a press) always wins while it is in
 *     view; the others wait. It is never paused by this module (it already pauses off screen).
 *  3. Otherwise the candidate that is already running keeps the slot until it is done or leaves
 *     the screen (no flicker between two moments while the visitor scrolls).
 *  4. Otherwise the one whose centre is nearest the viewport centre wins; ties go to the first
 *     candidate in the list.
 * The losers are not cancelled: they simply wait and play when the slot comes to them.
 */
/** One motion that wants to play. */
export interface LoudCandidate {
  id: string;
  /** It has something loud to play right now (armed and in view, ...). */
  wantsToPlay: boolean;
  inView: boolean;
  /** Absolute px between the candidate's centre and the viewport's vertical centre. */
  distanceToViewportCentre: number;
  /** Started by the visitor, so it must not be paused. */
  userDriven: boolean;
  /** It held the slot at the last decision. */
  running?: boolean;
}

/** Returns the id of the candidate that may play now, or null. */
export function pickLoudSlot(candidates: readonly LoudCandidate[]): string | null {
  const live = candidates.filter((c) => c.wantsToPlay && c.inView);
  if (live.length === 0) return null;
  const driven = live.filter((c) => c.userDriven);
  if (driven.length > 0) return nearest(driven);
  const holder = live.find((c) => c.running);
  if (holder) return holder.id;
  return nearest(live);
}

function nearest(list: readonly LoudCandidate[]): string {
  let best = list[0]!;
  for (const c of list) if (c.distanceToViewportCentre < best.distanceToViewportCentre) best = c;
  return best.id;
}
