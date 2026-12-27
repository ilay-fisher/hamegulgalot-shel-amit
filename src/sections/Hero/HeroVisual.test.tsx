/** D19 and R5: what shows while the scene gets ready, and its time limit, with the scene mocked. */
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import type { RollSceneOptions } from '../../gl/rollScene';
import { SCENE_TIME_LIMIT_MS } from './heroMode';
import { HeroVisual } from './HeroVisual';

const made: RollSceneOptions[] = [];
let failStart: 'no' | 'throws' | 'rejects' | 'hangs' = 'no';
/** Answers a hung start, late. */
let answer: (scene: unknown) => void = () => {};
/** A hung scene chunk holds its release here. */
const chunk = vi.hoisted(() => ({ hang: false, release: () => {} }));
vi.mock('../../lib/lazyModule', () => ({
  lazyModule: (_name: string, load: () => Promise<unknown>) => () =>
    chunk.hang ? new Promise((resolve) => (chunk.release = () => resolve(load()))) : load(),
}));
vi.mock('../../gl/stageLogic', async (original) => ({ ...(await original<object>()), isWebGLAvailable: () => true }));
vi.mock('../../gl/rollScene', () => ({
  createRollScene: vi.fn((opts: RollSceneOptions) => {
    made.push(opts);
    if (failStart === 'throws') throw new Error('forced');
    if (failStart === 'rejects') return Promise.reject(new Error('forced'));
    if (failStart === 'hangs') return new Promise((resolve) => (answer = resolve));
    return Promise.resolve({ setScroll: vi.fn(), setIdle: vi.fn(), setInView: vi.fn(), dispose: vi.fn() });
  }),
}));

describe('HeroVisual while the scene gets ready', () => {
  it('rests quietly, and shows the pause button only with the drawn roll', async () => {
    const { container } = render(<HeroVisual />);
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
    await vi.waitFor(() => expect(container.querySelector('[data-hero-visual="still"]')).not.toBeNull());
    expect(screen.getByRole('img', { name: copy.alts.rolls })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    // The reason is logged by an effect, which can run after the still is already in the DOM.
    await vi.waitFor(() => expect(warn.mock.calls.flat().join(' ')).toContain('start-failed'));
    unmount();
    warn.mockRestore();
    failStart = 'no';
  });
});

describe('HeroVisual when getting ready takes too long', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    failStart = 'no';
    chunk.hang = false;
    made.length = 0;
  });

  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const start = async (how: 'no' | 'hangs', hungChunk = false) => {
    vi.useFakeTimers();
    failStart = how;
    chunk.hang = hungChunk;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = render(<HeroVisual />);
    await pass(0);
    return { ...view, warn, state: () => view.container.querySelector('[data-hero-visual]')!.getAttribute('data-hero-visual') };
  };

  it('gives a slow phone connection a generous limit', () => {
    expect(SCENE_TIME_LIMIT_MS).toBeGreaterThanOrEqual(15_000);
    expect(SCENE_TIME_LIMIT_MS).toBeLessThanOrEqual(30_000);
  });

  it('gives up on a scene that never gets ready, shows the still and frees a late answer', async () => {
    const { state, warn, unmount } = await start('hangs');
    await pass(SCENE_TIME_LIMIT_MS - 100);
    expect(state()).toBe('loading');
    await pass(100);
    expect(state()).toBe('still');
    expect(made.at(-1)!.signal!.aborted).toBe(true);
    expect(warn.mock.calls.flat().join(' ')).toContain('timed-out');

    const dispose = vi.fn();
    answer({ setScroll: vi.fn(), setIdle: vi.fn(), setInView: vi.fn(), dispose });
    await pass(0);
    expect(dispose).toHaveBeenCalled();
    expect(state()).toBe('still');
    unmount();
  });

  it('gives up on a scene chunk that never arrives, and does not start it when it does', async () => {
    const { state, unmount } = await start('no', true);
    await pass(SCENE_TIME_LIMIT_MS);
    expect(state()).toBe('still');
    chunk.release();
    await pass(1000);
    expect(made).toHaveLength(0);
    expect(state()).toBe('still');
    unmount();
  });

  it('keeps a scene that was ready in time', async () => {
    const { state, unmount } = await start('no');
    await vi.waitFor(() => expect(made).toHaveLength(1));
    await pass(0);
    act(() => made[0]!.onFirstFrame!());
    await pass(SCENE_TIME_LIMIT_MS * 2);
    expect(state()).toBe('scene');
    unmount();
  });
});
