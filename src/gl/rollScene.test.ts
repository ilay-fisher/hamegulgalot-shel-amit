/** R5, D19, D39: the scene's loop, pause, scroll link, textures, context loss and disposal, with a fake renderer. */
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

const loadTexture = async () => new THREE.Texture();

const fake = (): RendererLike => ({
  render: vi.fn(),
  setSize: vi.fn(),
  setPixelRatio: vi.fn(),
  dispose: vi.fn(),
  forceContextLoss: vi.fn(),
});

async function make(extra: Partial<RollSceneOptions> = {}) {
  const container = document.createElement('div');
  const renderer = fake();
  const scene = (await createRollScene({ container, loadTexture, createRenderer: () => renderer, ...extra }))!;
  return { container, renderer, scene };
}

describe('createRollScene', () => {
  it('returns null and leaves no canvas when the context cannot be created', async () => {
    const container = document.createElement('div');
    expect(await createRollScene({ container, loadTexture, createRenderer: () => null })).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('mounts a decorative canvas', async () => {
    const { container, scene } = await make();
    expect(container.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true');
    scene.dispose();
  });

  it('keeps moving while idle motion is on, and pause stops only the idle motion', async () => {
    const { container, renderer, scene } = await make();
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

  it('stops drawing while off screen or hidden', async () => {
    const { container, renderer, scene } = await make();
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

  it('reports a lost context', async () => {
    const onContextLost = vi.fn();
    const { container, renderer, scene } = await make({ onContextLost });
    container.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(onContextLost).toHaveBeenCalledOnce();
    scene.dispose();
    expect(renderer.forceContextLoss, 'the context is already gone').not.toHaveBeenCalled();
  });

  it('disposes geometries, materials, textures and the renderer, and removes the canvas', async () => {
    const geo = vi.spyOn(THREE.BufferGeometry.prototype as BufferGeometry, 'dispose');
    const mat = vi.spyOn(THREE.Material.prototype as Material, 'dispose');
    const tex = vi.spyOn(THREE.Texture.prototype, 'dispose');
    const { container, renderer, scene } = await make();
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

describe('getting ready without blocking', () => {
  it('compiles the shaders before the first frame, and reports that frame once', async () => {
    const order: string[] = [];
    const renderer = fake();
    renderer.compileAsync = vi.fn(async () => void order.push('compile'));
    vi.mocked(renderer.render).mockImplementation(() => void order.push('render'));
    const onFirstFrame = vi.fn();
    const { scene } = await make({ createRenderer: () => renderer, onFirstFrame });
    run(500);
    expect(order.slice(0, 2)).toEqual(['compile', 'render']);
    expect(onFirstFrame).toHaveBeenCalledOnce();
    scene.dispose();
  });

  it('is abandoned cleanly when the caller has gone', async () => {
    const container = document.createElement('div');
    const renderer = fake();
    const gone = new AbortController();
    gone.abort();
    const scene = await createRollScene({ container, loadTexture, createRenderer: () => renderer, signal: gone.signal });
    expect(scene).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('is released at once when given up while a picture never answers, and a late one is freed', async () => {
    const container = document.createElement('div');
    const renderer = fake();
    const waiting: ((t: THREE.Texture) => void)[] = [];
    const hung = () => new Promise<THREE.Texture>((resolve) => waiting.push(resolve));
    const limit = new AbortController();
    const made = createRollScene({ container, createRenderer: () => renderer, loadTexture: hung, signal: limit.signal });
    await vi.waitFor(() => expect(waiting).toHaveLength(2));
    limit.abort();
    expect(await made).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledOnce();

    const late = [new THREE.Texture(), new THREE.Texture()];
    const freed = late.map((t) => vi.spyOn(t, 'dispose'));
    waiting.forEach((resolve, i) => resolve(late[i]!));
    await vi.waitFor(() => freed.forEach((dispose) => expect(dispose).toHaveBeenCalled()));
    run(500);
    expect(renderer.render).not.toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(container.querySelector('canvas')).toBeNull();
  });
});

describe('the crumbs', () => {
  it('are gone before the edge of the canvas, also those nearer to the camera than the slice', async () => {
    const container = document.createElement('div');
    Object.defineProperties(container, { clientWidth: { value: 300 }, clientHeight: { value: 210 } });
    const renderer = fake();
    const scene = (await createRollScene({ container, loadTexture, createRenderer: () => renderer }))!;
    const matrix = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    let farthest = 0;
    for (let step = 0; step <= 40; step++) {
      scene.setScroll(step / 40);
      run(500);
      const [world, camera] = vi.mocked(renderer.render).mock.calls.at(-1)! as [THREE.Scene, THREE.Camera];
      camera.updateMatrixWorld();
      const cloud = world.children.find((c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh)!;
      for (let i = 0; i < cloud.count; i++) {
        cloud.getMatrixAt(i, matrix);
        if (size.setFromMatrixScale(matrix).x < 0.001) continue;
        at.setFromMatrixPosition(matrix).project(camera);
        farthest = Math.max(farthest, Math.abs(at.x), Math.abs(at.y));
      }
    }
    expect(farthest).toBeGreaterThan(0.5);
    expect(farthest).toBeLessThanOrEqual(0.96);
    scene.dispose();
  });
});

describe('the pointer', () => {
  const move = (target: EventTarget, clientX: number) =>
    target.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 10, bubbles: true }));

  async function ready() {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: fine') }));
    const made = await make();
    made.container.querySelector('canvas')!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
    run(3000);
    const lean = () => Number(made.container.dataset.rollPointer);
    return { ...made, lean };
  }

  it('leans towards a mouse over the visual and settles back when it leaves', async () => {
    const { container, scene, lean } = await ready();
    move(container, 200);
    run(1500);
    expect(lean()).toBeGreaterThan(0.05);
    container.dispatchEvent(new Event('pointerleave'));
    run(3000);
    expect(lean()).toBeCloseTo(0, 2);
    scene.dispose();
  });

  it('ignores a mouse elsewhere on the page, and any mouse while paused', async () => {
    const { container, scene, lean } = await ready();
    move(window, 200);
    run(1500);
    expect(lean()).toBeCloseTo(0, 2);
    scene.setIdle(false);
    run(3000);
    move(container, 200);
    run(1500);
    expect(lean()).toBeCloseTo(0, 2);
    expect(container.dataset.loop).toBe('stopped');
    scene.dispose();
  });
});

describe('when the start goes wrong', () => {
  it('leaves no canvas behind when a step throws', async () => {
    const container = document.createElement('div');
    const renderer = fake();
    renderer.initTexture = () => {
      throw new Error('forced');
    };
    await expect(createRollScene({ container, loadTexture, createRenderer: () => renderer })).rejects.toThrow('forced');
    expect(container.querySelector('canvas')).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });

  it('detaches its observers and listeners when the first resize throws', async () => {
    const disconnected: string[] = [];
    for (const name of ['ResizeObserver', 'IntersectionObserver'])
      vi.stubGlobal(
        name,
        class {
          observe() {}
          disconnect() {
            disconnected.push(name);
          }
        },
      );
    const removed = vi.spyOn(document, 'removeEventListener');
    const container = document.createElement('div');
    const renderer = fake();
    renderer.setSize = () => {
      throw new Error('forced');
    };
    await expect(createRollScene({ container, loadTexture, createRenderer: () => renderer })).rejects.toThrow('forced');
    expect(disconnected.sort()).toEqual(['IntersectionObserver', 'ResizeObserver']);
    expect(removed.mock.calls.map(([type]) => type)).toContain('visibilitychange');
    expect(container.querySelector('canvas')).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });

  it('gives up before the first frame when a shader program did not link', async () => {
    const container = document.createElement('div');
    const renderer = fake();
    renderer.info = { programs: [{ program: {} as WebGLProgram }] };
    renderer.getContext = () => ({ getProgramParameter: () => false, LINK_STATUS: 1 }) as unknown as WebGL2RenderingContext;
    const onShaderError = vi.fn();
    const onFirstFrame = vi.fn();
    const scene = await createRollScene({ container, loadTexture, createRenderer: () => renderer, onShaderError, onFirstFrame });
    run(500);
    expect(scene).toBeNull();
    expect(onShaderError).toHaveBeenCalledOnce();
    expect(onFirstFrame).not.toHaveBeenCalled();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('compiles plainly where the browser cannot compile in parallel', async () => {
    const renderer = fake();
    renderer.compileAsync = vi.fn(async () => {});
    renderer.compile = vi.fn();
    renderer.extensions = { has: () => false };
    const { scene } = await make({ createRenderer: () => renderer });
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    expect(renderer.compile).toHaveBeenCalledOnce();
    scene.dispose();
  });
});

describe('when a photo texture does not load', () => {
  it('rejects, draws nothing and leaves no canvas behind', async () => {
    const container = document.createElement('div');
    const renderer = fake();
    const failing = async () => Promise.reject(new Error('404'));
    await expect(createRollScene({ container, createRenderer: () => renderer, loadTexture: failing })).rejects.toThrow(
      'roll-face',
    );
    expect(renderer.render).not.toHaveBeenCalled();
    expect(container.querySelector('canvas')).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });
});
