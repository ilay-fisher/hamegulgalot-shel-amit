/** D19 and R5: what shows while the scene gets ready, with the scene itself mocked. */
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../../content/copy';
import type { RollSceneOptions } from '../../gl/rollScene';
import { HeroVisual } from './HeroVisual';

const made: RollSceneOptions[] = [];
vi.mock('../../gl/stageLogic', async (original) => ({ ...(await original<object>()), isWebGLAvailable: () => true }));
vi.mock('../../gl/rollScene', () => ({
  createRollScene: vi.fn(async (opts: RollSceneOptions) => {
    made.push(opts);
    return { setScroll: vi.fn(), setIdle: vi.fn(), setInView: vi.fn(), dispose: vi.fn() };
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
