/** The pure rule of the scroll moment: which step is active. */
import { describe, expect, it } from 'vitest';
import { stepAt } from './playback';

describe('stepAt', () => {
  it('gives each step an equal third of the held scroll', () => {
    expect([0, 0.33, 0.34, 0.66, 0.67, 1].map((p) => stepAt(p, 3))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('clamps progress that overshoots the section', () => {
    expect(stepAt(-0.2, 3)).toBe(0);
    expect(stepAt(1.4, 3)).toBe(2);
  });
});
