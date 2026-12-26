/** D19, D30 and R5: when the scene is asked for and what shows meanwhile, with the scene itself mocked. */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import type { RollSceneOptions } from '../../gl/rollScene';
import { fakeLargestPaint } from '../../test/largestPaint';
import { HeroVisual } from './HeroVisual';

const made: RollSceneOptions[] = [];
let failStart: 'no' | 'throws' | 'rejects' = 'no';
vi.mock('../../gl/stageLogic', async (original) => ({ ...(await original<object>()), isWebGLAvailable: () => true }));
vi.mock('../../gl/rollScene', () => ({
  createRollScene: vi.fn((opts: RollSceneOptions) => {
    made.push(opts);
    if (failStart === 'throws') throw new Error('forced');
    if (failStart === 'rejects') return Promise.reject(new Error('forced'));
    return Promise.resolve({ setScroll: vi.fn(), setIdle: vi.fn(), setInView: vi.fn(), dispose: vi.fn() });
  }),
}));

let paint: ReturnType<typeof fakeLargestPaint>;
beforeEach(() => {
  paint = fakeLargestPaint();
});
afterEach(() => vi.unstubAllGlobals());

/** Lets a pending import and the effects after it finish while the timers are faked. */
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('HeroVisual while the scene gets ready', () => {
  it('rests quietly, and shows the pause button only with the drawn roll', async () => {
    const { container } = render(<HeroVisual />);
    act(() => paint.report());
    await vi.waitFor(() => expect(made.length).toBeGreaterThan(0));
    await act(async () => {});
    expect(container.querySelector('[data-hero-visual="loading"]')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    act(() => made.at(-1)!.onFirstFrame!());
    expect(container.querySelector('[data-hero-visual="scene"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: copy.hero.motionPause })).toBeInTheDocument();
  });
});

describe('HeroVisual when the start fails', () => {
  it.each(['throws', 'rejects'] as const)('shows the still and no button when creation %s', async (how) => {
    failStart = how;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container, unmount } = render(<HeroVisual />);
    act(() => paint.report());
    await vi.waitFor(() => expect(container.querySelector('[data-hero-visual="still"]')).not.toBeNull(), { timeout: 3000 });
    expect(screen.getByRole('img', { name: copy.alts.singleBox })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    // The reason is logged by an effect, which can run after the still is already in the DOM.
    await vi.waitFor(() => expect(warn.mock.calls.flat().join(' ')).toContain('start-failed'));
    unmount();
    warn.mockRestore();
    failStart = 'no';
  });
});

// Last: jsdom's animation frames do not restart for real timers once they have been faked.
describe('HeroVisual waits for the largest paint before loading the scene (D30)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    made.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks for nothing before the paint is reported, then asks once the reports are quiet', async () => {
    const { container } = render(<HeroVisual />);
    await pass(300);
    expect(made).toHaveLength(0);
    act(() => paint.report());
    await pass(400);
    expect(made).toHaveLength(0);
    await pass(200);
    expect(made).toHaveLength(1);
    // Until then the box rests as before: no still, no button.
    expect(container.querySelector('[data-hero-visual="loading"]')).not.toBeNull();
  });

  it('asks after the time limit when nothing is reported', async () => {
    render(<HeroVisual />);
    await pass(900);
    expect(made).toHaveLength(0);
    await pass(200);
    expect(made).toHaveLength(1);
  });

  it('asks for nothing once unmounted', async () => {
    const { unmount } = render(<HeroVisual />);
    act(() => paint.report());
    unmount();
    await pass(5000);
    expect(made).toHaveLength(0);
    expect(paint.connected()).toBe(false);
  });

  it('neither waits nor asks under reduced motion, and shows the still', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
    );
    render(<HeroVisual />);
    expect(screen.getByRole('img', { name: copy.alts.singleBox })).toBeInTheDocument();
    expect(paint.connected()).toBe(false);
    await pass(5000);
    expect(made).toHaveLength(0);
  });
});
