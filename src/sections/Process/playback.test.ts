/** The pure rules of the scroll moment: which step is active and which stretch of the video it plays. */
import { describe, expect, it } from 'vitest';
import { END_SLACK, restAt, seekTarget, segmentOf, stepAt } from './playback';

describe('stepAt', () => {
  it('gives each step an equal third of the held scroll', () => {
    expect([0, 0.33, 0.34, 0.66, 0.67, 1].map((p) => stepAt(p, 3))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('clamps progress that overshoots the section', () => {
    expect(stepAt(-0.2, 3)).toBe(0);
    expect(stepAt(1.4, 3)).toBe(2);
  });
});

describe('segmentOf', () => {
  it('cuts the video into one stretch per step, none longer than five seconds', () => {
    const parts = [0, 1, 2].map((i) => segmentOf(i, 3, 5.333));
    expect(parts[0]![0]).toBe(0);
    expect(parts[2]![1]).toBeCloseTo(5.333);
    expect(parts[1]![0]).toBeCloseTo(parts[0]![1]);
    for (const [from, to] of parts) expect(to - from).toBeLessThan(5);
  });
});

describe('seekTarget', () => {
  it('plays on without seeking when the playhead is already at the stretch', () => {
    expect(seekTarget(1.77, 1.78, 3.56)).toBeNull();
    expect(seekTarget(2.5, 1.78, 3.56)).toBeNull();
  });
  it('seeks to the start when the playhead is elsewhere', () => {
    expect(seekTarget(0.2, 3.56, 5.33)).toBe(3.56);
    expect(seekTarget(5.33, 0, 1.78)).toBe(0);
  });
  it('replays a stretch whose end has been reached', () => {
    expect(seekTarget(1.78, 0, 1.78)).toBe(0);
  });
});

describe('restAt', () => {
  it('returns a playhead that overshot its stretch to the stretch\'s last frame', () => {
    expect(restAt(2.38, 1.78)).toBeCloseTo(1.78 - END_SLACK);
  });
  it('leaves a playhead that stopped inside the stretch alone', () => {
    expect(restAt(1.76, 1.78)).toBeNull();
  });
});
