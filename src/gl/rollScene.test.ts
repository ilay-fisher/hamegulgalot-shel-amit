/** R5 and D19: the scene's loop, pause, scroll link, context loss and disposal, with a fake renderer. */
import type { BufferGeometry, Material } from 'three';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRollScene, type RendererLike, type RollSceneOptions } from './rollScene';

let frames: ((t: number) => void)[] = [];
let now = 0;
const run = (ms: number) => {
  for (let i = 0; i < ms / 16; i++) {
    now += 16;
    const due = frames;
    frames = [];
    due.forEach((f) => f(now));
  }
};

beforeEach(() => {
  frames = [];
  now = 0;
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const fake = (): RendererLike => ({
  render: vi.fn(),
  setSize: vi.fn(),
  setPixelRatio: vi.fn(),
  dispose: vi.fn(),
  forceContextLoss: vi.fn(),
});

function make(extra: Partial<RollSceneOptions> = {}) {
  const container = document.createElement('div');
  const renderer = fake();
  const scene = createRollScene({ container, createRenderer: () => renderer, ...extra })!;
  return { container, renderer, scene };
}

describe('createRollScene', () => {
  it('returns null and leaves no canvas when the context cannot be created', () => {
    const container = document.createElement('div');
    expect(createRollScene({ container, createRenderer: () => null })).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('mounts a decorative canvas', () => {
    const { container, scene } = make();
    expect(container.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true');
    scene.dispose();
  });

  it('keeps moving while idle motion is on, and pause stops only the idle motion', () => {
    const { container, renderer, scene } = make();
    run(8000);
    const a = container.dataset.rollIdle;
    run(1000);
    expect(container.dataset.rollIdle).not.toBe(a);

    scene.setIdle(false);
    run(3000);
    const calls = vi.mocked(renderer.render).mock.calls.length;
    const held = container.dataset.rollIdle;
    run(1000);
    expect(container.dataset.rollIdle).toBe(held);
    expect(vi.mocked(renderer.render).mock.calls.length, 'at rest nothing is drawn').toBe(calls);

    const before = container.dataset.rollScroll;
    scene.setScroll(1);
    run(200);
    expect(container.dataset.rollScroll).not.toBe(before);
    scene.dispose();
  });

  it('stops drawing while off screen or hidden', () => {
    const { container, renderer, scene } = make();
    run(500);
    scene.setInView(false);
    const calls = vi.mocked(renderer.render).mock.calls.length;
    run(500);
    expect(vi.mocked(renderer.render).mock.calls.length).toBe(calls);
    expect(container.dataset.loop).toBe('stopped');
    scene.setInView(true);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    run(500);
    expect(container.dataset.loop).toBe('stopped');
    hidden.mockRestore();
    scene.dispose();
  });

  it('reports a lost context', () => {
    const onContextLost = vi.fn();
    const { container, scene } = make({ onContextLost });
    container.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(onContextLost).toHaveBeenCalledOnce();
    scene.dispose();
  });

  it('disposes geometries, materials, textures and the renderer, and removes the canvas', () => {
    const geo = vi.spyOn(THREE.BufferGeometry.prototype as BufferGeometry, 'dispose');
    const mat = vi.spyOn(THREE.Material.prototype as Material, 'dispose');
    const tex = vi.spyOn(THREE.Texture.prototype, 'dispose');
    const { container, renderer, scene } = make();
    scene.dispose();
    scene.dispose();
    expect(geo.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(mat.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(tex.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(renderer.forceContextLoss).toHaveBeenCalledOnce();
    expect(container.querySelector('canvas')).toBeNull();
  });
});
