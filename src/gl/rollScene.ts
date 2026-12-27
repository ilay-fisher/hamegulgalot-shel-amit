/**
 * The hero's WebGL scene (DECISIONS D2, D19, D39): one rolled slice, made from the photographs, crumbs flying around it and a contact
 * shadow on a transparent canvas. The stage duties (capped DPR, resize, pause off screen or in a
 * hidden tab, context loss, disposal) are ported from ilay-fisher-portfolio `lib/glStage.ts`.
 *
 * Imported only through a dynamic import, so three.js stays out of the entry bundle. Getting ready is
 * split into short tasks (photo textures, scene, shader compile, uploads) with the browser free in between,
 * so the page stays responsive. It draws on demand: a frame is requested only while something moves. State is mirrored to `data-*` attributes
 * of the container for the e2e tests.
 */
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Camera,
  type Texture,
} from 'three';
import { createLogger } from '../lib/logger';
import { isAtRest, SPRING_SOFT, springStep, type SpringState } from '../lib/spring';
import { crumbCount, crumbPosition, layoutCrumbs } from './crumbs';
import { BOB, fitAt, fitScales, FOV, IDLE_YAW, LEAN, placeCamera, restView, rollRotation } from './framing';
import { buildSliceGeometry, hullPoints, THICKNESS } from './sliceGeometry';
import { HALF_WIDTH, OUTLINE } from './rollOutline';
import { cappedDpr, crumbScale, scrollYaw, shadowHeight, shouldRun } from './stageLogic';
import { loadRollTextures, shadowTexture, type LoadTexture } from './textures';

const log = createLogger('rollscene');

/** A shader compile that has not reported back by now is left to the first frame. */
const COMPILE_TIMEOUT_MS = 4000;

/** The part of `WebGLRenderer` the scene uses, so tests can pass a fake. */
export interface RendererLike {
  render(scene: Scene, camera: Camera): void;
  setSize(width: number, height: number, updateStyle: boolean): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
  forceContextLoss(): void;
  /** Compiles the shaders without blocking, where the browser can. */
  compileAsync?(scene: Scene, camera: Camera): Promise<unknown>;
  /** Compiles the shaders, blocking. */
  compile?(scene: Scene, camera: Camera): unknown;
  /** Tells whether the browser can compile in parallel. */
  extensions?: { has(name: string): boolean };
  /** The programs compiled so far, to check that each one linked. */
  info?: { programs: { program: WebGLProgram }[] | null };
  getContext?(): WebGLRenderingContext | WebGL2RenderingContext;
  /** Uploads one texture ahead of the first frame. */
  initTexture?(texture: Texture): void;
}

/** Options for {@link createRollScene}. */
export interface RollSceneOptions {
  /** Element that sizes the canvas; the canvas is appended to it. */
  container: HTMLElement;
  /** Delay before the slice enters, so the words arrive first. */
  enterDelayMs?: number;
  /** The slice is on screen for the first time. */
  onFirstFrame?: () => void;
  /** Aborted when the caller gives up (gone, or out of time): a scene still getting ready is abandoned. */
  signal?: AbortSignal;
  /** A shader did not compile or link: show the still. */
  onShaderError?: () => void;
  /** The browser dropped the context: show the still. */
  onContextLost?: () => void;
  /** Replaced in tests. Returns null when no context can be made. */
  createRenderer?: (canvas: HTMLCanvasElement) => RendererLike | null;
  /** Replaced in tests. Rejects when a picture does not load. */
  loadTexture?: LoadTexture;
}

/** A mounted scene. */
export interface RollScene {
  /** Scroll progress through the hero, 0 to 1. */
  setScroll(progress: number): void;
  /** Turns the idle rotation and the crumb drift on or off (the pause button). */
  setIdle(on: boolean): void;
  /** Called by the IntersectionObserver; public so tests can drive it. */
  setInView(inView: boolean): void;
  /** Releases every GPU object and removes the canvas. */
  dispose(): void;
}

function defaultRenderer(canvas: HTMLCanvasElement): RendererLike | null {
  // The context is requested here because three.js prints console errors when it fails to make one.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  return new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
}

/** Pushes the corners of a crumb in and out, keyed by position so shared corners stay joined. */
function lumpy<T extends BufferGeometry>(geometry: T): T {
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    const f = 0.55 + 0.9 * (n - Math.floor(n));
    at.setXYZ(i, x * f, y * f, z * f);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Gives the browser a turn between two pieces of work. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The textures of the scene: two from the photographs and the painted shadow. */
interface Prepared {
  faceMap: Texture;
  crustMap: Texture;
  shadowMap: Texture;
}

/**
 * Builds and starts the scene. Resolves to null when WebGL2 cannot be used (show the still), when a
 * shader does not link, when the context is lost while getting ready, or when the caller's signal
 * aborted, which releases the scene at once even while a picture has still not answered.
 * Rejects, leaving no canvas behind, when a step throws.
 */
export async function createRollScene(opts: RollSceneOptions): Promise<RollScene | null> {
  const { container, signal } = opts;
  if (signal?.aborted) return null;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.opacity = '0';
  let renderer: RendererLike | null = null;
  try {
    renderer = (opts.createRenderer ?? defaultRenderer)(canvas);
  } catch (error) {
    log.warn('renderer could not be created', error);
  }
  if (!renderer) return null;
  container.appendChild(canvas);

  const context = { lost: false };
  const onLost = (event: Event) => {
    event.preventDefault();
    context.lost = true;
    log.warn('context lost');
    opts.onContextLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost);

  const textures: Texture[] = [];
  let release: (() => void) | null = null;
  /** Releases whatever exists by now: the whole scene once it is mounted, else the parts. */
  const abandon = () => {
    canvas.removeEventListener('webglcontextlost', onLost);
    if (release) release();
    else {
      for (const t of textures) t.dispose();
      renderer.dispose();
      // Asking a lost context to lose itself again only prints a warning.
      if (!context.lost) renderer.forceContextLoss();
      canvas.remove();
    }
    log.info('abandoned before the first frame');
    return null;
  };
  const abandoned = () => context.lost || (signal?.aborted ?? false);
  // The pictures are the one step with no end of its own, so only they are raced against the signal.
  const givenUp = new Promise<null>((resolve) => signal?.addEventListener('abort', () => resolve(null), { once: true }));

  const prepare = async (): Promise<RollScene | null> => {
    const loading = loadRollTextures(opts.loadTexture);
    const loaded = await Promise.race([loading, givenUp]);
    if (!loaded) {
      // An answer that still comes is freed at once; nothing of it reaches the GPU.
      loading.then(
        ({ face, crust }) => [face, crust].forEach((t) => t.dispose()),
        (error: unknown) => log.warn('a picture failed after the scene was given up', error),
      );
      return abandon();
    }
    const { face: faceMap, crust: crustMap } = loaded;
    textures.push(faceMap, crustMap);
    if (abandoned()) return abandon();
    await breathe();
    if (abandoned()) return abandon();
    const shadowMap = shadowTexture();
    textures.push(shadowMap);
    await breathe();
    if (abandoned()) return abandon();

    const stage = mount(opts, canvas, renderer, context, { faceMap, crustMap, shadowMap });
    release = stage.handle.dispose;

    await breathe();
    await stage.compile();
    if (abandoned()) return abandon();
    if (!linked(renderer)) {
      log.warn('a shader program did not link');
      opts.onShaderError?.();
      return abandon();
    }
    for (const texture of textures) {
      await breathe();
      if (abandoned()) return abandon();
      renderer.initTexture?.(texture);
    }
    await breathe();
    if (abandoned()) return abandon();
    stage.start();
    return {
      ...stage.handle,
      dispose: () => {
        canvas.removeEventListener('webglcontextlost', onLost);
        stage.handle.dispose();
      },
    };
  };

  try {
    return await prepare();
  } catch (error) {
    abandon();
    throw error;
  }
}

/** Whether every program compiled so far linked. A renderer that cannot say is trusted. */
function linked(renderer: RendererLike): boolean {
  const gl = renderer.getContext?.();
  if (!gl) return true;
  return (renderer.info?.programs ?? []).every((p) => gl.getProgramParameter(p.program, gl.LINK_STATUS));
}

function mount(
  opts: RollSceneOptions,
  canvas: HTMLCanvasElement,
  renderer: RendererLike,
  context: { lost: boolean },
  { faceMap, crustMap, shadowMap }: Prepared,
) {
  const { container } = opts;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);

  // Soft, nearly white light: warmer light turns the ivory cream tan.
  scene.add(new HemisphereLight(0xffffff, 0xd6ccbc, 1.3));
  const key = new DirectionalLight(0xfff7ec, 1.5);
  key.position.set(-4, 5, 6);
  const fill = new DirectionalLight(0xffffff, 0.35);
  fill.position.set(3, 1, 6);
  // From behind and above: it draws the rounded edge of the dark dough against the cream page.
  const rim = new DirectionalLight(0xfff4e6, 0.9);
  rim.position.set(5, 3, -2);
  scene.add(key, fill, rim);

  const sliceGeometry = buildSliceGeometry();
  const faceMaterial = new MeshStandardMaterial({
    map: faceMap,
    roughness: 0.78,
    // Most of the face's colour is its own, so it stays the photograph's however the slice is turned.
    emissive: 0xffffff,
    emissiveMap: faceMap,
    emissiveIntensity: 0.6,
  });
  faceMaterial.color.setScalar(0.42);
  // Lambert: the crust is matte and crumbly, so it takes no shine from any angle. Its relief is the
  // photograph's own grain.
  const doughMaterial = new MeshLambertMaterial({ map: crustMap, bumpMap: crustMap, bumpScale: 5 });
  const slice = new Mesh(sliceGeometry, [faceMaterial, doughMaterial]);
  const roll = new Group();
  roll.add(slice);
  scene.add(roll);

  const crumbs = layoutCrumbs(crumbCount(window.innerWidth));
  const grow = crumbScale(window.innerWidth);
  const crumbGeometry = lumpy(new IcosahedronGeometry(1, 1));
  const crumbMaterial = new MeshStandardMaterial({ roughness: 1, flatShading: true });
  const cloud = new InstancedMesh(crumbGeometry, crumbMaterial, crumbs.length);
  cloud.frustumCulled = false;
  // The tones of the crust and of the filling; the dough crumbs differ a little among themselves.
  const dark = new Color('#43291d');
  const cream = new Color('#ecd8b2');
  const tone = new Color();
  crumbs.forEach((c, i) => cloud.setColorAt(i, c.cream ? cream : tone.copy(dark).multiplyScalar(0.65 + 0.7 * ((i * 0.618) % 1))));
  scene.add(cloud);

  const shadowGeometry = new PlaneGeometry(1, 1);
  const shadowMaterial = new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  let started = false;
  let disposed = false;
  let inView = true;
  let tabVisible = !document.hidden;
  let idle = true;
  let changed = true;
  let drawn = false;
  let raf = 0;
  let last: number | null = null;
  let frame = 0;
  let clock = 0;
  let waited = 0;
  let scroll = 0;
  let tilt = 0.5;
  let viewHalfWidth = 3;
  let viewHalfHeight = 3;
  const hull = hullPoints();
  /** Scale of the slice by scroll position that keeps it inside this canvas. */
  let fit = [1];
  let entrance: SpringState = { x: 0, v: 0 };
  let pointerX: SpringState = { x: 0, v: 0 };
  let pointerY: SpringState = { x: 0, v: 0 };
  /** How much the crumbs give way to the pointer, 0 to 1. */
  let push: SpringState = { x: 0, v: 0 };
  const pointer = { x: 0, y: 0, active: false };
  const dummy = new Object3D();
  const seen = new Vector3();

  // While paused the pointer springs are frozen, so they never ask for a frame.
  const pointerAtRest = () =>
    !idle ||
    (isAtRest(pointerX, pointer.x, 0.002) &&
      isAtRest(pointerY, pointer.y, 0.002) &&
      isAtRest(push, pointer.active ? 1 : 0, 0.002));
  const entered = () => entrance.x === 1 && entrance.v === 0;

  function draw(dt: number): void {
    if (idle) clock += dt;
    if (!entered()) {
      waited += dt * 1000;
      if (waited >= (opts.enterDelayMs ?? 0)) entrance = springStep(entrance, 1, dt, SPRING_SOFT);
      if (isAtRest(entrance, 1, 0.002)) entrance = { x: 1, v: 0 };
    }
    if (idle) {
      pointerX = springStep(pointerX, pointer.x, dt, SPRING_SOFT);
      pointerY = springStep(pointerY, pointer.y, dt, SPRING_SOFT);
      push = springStep(push, pointer.active ? 1 : 0, dt, SPRING_SOFT);
    }

    const e = entrance.x;
    const away = 1 - e;
    // Two slow waves: the idle turn, and a smaller nod at another pace.
    const sway = Math.sin(clock * 0.5);
    const pose = { scroll, sway, nod: Math.sin(clock * 0.37), pointerX: pointerX.x, pointerY: pointerY.x, away };
    roll.rotation.set(...rollRotation(tilt, pose));
    roll.position.y = BOB * Math.sin(clock * 0.8) - 0.9 * away;
    const size = fitAt(fit, scroll);
    roll.scale.setScalar(size * (0.84 + 0.16 * e));

    // Pointer position on the plane of the slice, for the crumbs to move away from.
    const px = pointerX.x * viewHalfWidth;
    const py = pointerY.x * viewHalfHeight;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    crumbs.forEach((c, i) => {
      const p = crumbPosition(c, clock, scroll * 0.9 - away * 0.8);
      let x = p.x * cos - p.y * sin;
      let y = p.x * sin + p.y * cos;
      const d = Math.hypot(x - px, y - py);
      if (d < 1 && d > 0.001) {
        const away = ((1 - d) * 0.45 * push.x) / d;
        x += (x - px) * away;
        y += (y - py) * away;
      }
      dummy.position.set(x + pointerX.x * p.z * 0.12, y + pointerY.x * p.z * 0.12, p.z);
      dummy.rotation.set(c.phase + clock * c.speed * 5, c.phase * 2 + clock * c.speed * 3, 0);
      // A crumb shrinks away before it reaches the edge of the canvas, so none is ever cut in half.
      // Judged where the camera sees it: a near crumb stands further out than a far one.
      seen.copy(dummy.position).project(camera);
      const edge = Math.max(Math.abs(seen.x), Math.abs(seen.y));
      const inside = Math.min(1, Math.max(0, (0.96 - edge) / 0.1));
      dummy.scale
        .set(c.size * (1 + 0.5 * Math.sin(c.phase)), c.size * (0.7 + 0.25 * Math.cos(c.phase * 3)), c.size * 0.8)
        .multiplyScalar(e * inside * grow);
      dummy.updateMatrix();
      cloud.setMatrixAt(i, dummy.matrix);
    });
    cloud.instanceMatrix.needsUpdate = true;

    // The lowest point of the tilted outline itself: its ends are rounded, so a box would hang too low.
    const lowest = (-Math.min(...OUTLINE.map(([x, y]) => x * sin + y * cos)) + THICKNESS * 0.2) * size;
    shadow.position.set(0.15, shadowHeight(lowest, viewHalfHeight), -0.1);
    shadow.scale.set(HALF_WIDTH * 2 * (0.82 - roll.position.y * 0.3) * size, 1.9 * size, 1);
    shadowMaterial.opacity = e;

    canvas.style.opacity = String(Math.min(1, Math.max(0, e * 1.8)));
    renderer.render(scene, camera);
    frame += 1;
    container.dataset.frame = String(frame);
    container.dataset.rollIdle = (IDLE_YAW * sway).toFixed(4);
    container.dataset.rollScroll = scrollYaw(scroll).toFixed(3);
    container.dataset.rollPointer = (LEAN * pointerX.x).toFixed(3);
    if (!drawn && e * 1.8 >= 1) {
      drawn = true;
      opts.onFirstFrame?.();
    }
  }

  const dirty = () => idle || changed || !entered() || !pointerAtRest();
  const wanted = () =>
    started && !context.lost && shouldRun({ disposed, inView, tabVisible, dirty: dirty() });

  function tick(t: number): void {
    raf = 0;
    if (!wanted()) return sync();
    // The clamp keeps a restored tab from jumping.
    const dt = last === null ? 1 / 60 : Math.min((t - last) / 1000, 1 / 20);
    last = t;
    changed = false;
    draw(dt);
    sync();
  }

  function sync(): void {
    if (wanted()) {
      if (!raf) raf = requestAnimationFrame(tick);
    } else {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = null;
    }
    container.dataset.loop = raf ? 'running' : 'stopped';
  }

  const invalidate = () => {
    changed = true;
    sync();
  };

  function resize(): void {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    const aspect = width / height;
    const view = restView(aspect);
    tilt = view.tilt;
    fit = fitScales(hull, aspect);
    viewHalfHeight = view.distance * Math.tan((FOV * Math.PI) / 360);
    viewHalfWidth = viewHalfHeight * aspect;
    camera.aspect = aspect;
    placeCamera(camera, view.distance);
    camera.updateMatrixWorld();
    renderer.setPixelRatio(cappedDpr(window.devicePixelRatio));
    renderer.setSize(width, height, false);
    log.debug('resize', { width, height });
    invalidate();
  }

  // Only a mouse over the visual itself, and only while the motion plays.
  const onPointer = (event: PointerEvent) => {
    if (!idle || event.pointerType === 'touch') return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const clamp = (v: number) => Math.min(1, Math.max(-1, v));
    pointer.x = clamp(((event.clientX - box.left) / box.width) * 2 - 1);
    pointer.y = clamp(1 - ((event.clientY - box.top) / box.height) * 2);
    pointer.active = true;
    sync();
  };
  const releasePointer = () => {
    pointer.x = 0;
    pointer.y = 0;
    pointer.active = false;
    sync();
  };
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
  if (finePointer) {
    container.addEventListener('pointermove', onPointer, { passive: true });
    container.addEventListener('pointerleave', releasePointer);
  }

  const onVisibility = () => {
    tabVisible = !document.hidden;
    sync();
  };
  document.addEventListener('visibilitychange', onVisibility);

  // A lost context draws nothing more; the caller swaps in the still.
  canvas.addEventListener('webglcontextlost', sync);

  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  sizes?.observe(container);
  const visibility =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver((entries) => {
          inView = entries[entries.length - 1]?.isIntersecting ?? inView;
          sync();
        });
  visibility?.observe(container);

  /** Stops the loop and lets go of everything outside the scene that would call back into it. */
  const detach = () => {
    disposed = true;
    sync();
    sizes?.disconnect();
    visibility?.disconnect();
    container.removeEventListener('pointermove', onPointer);
    container.removeEventListener('pointerleave', releasePointer);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', sync);
  };

  container.dataset.crumbs = String(crumbs.length);
  try {
    resize();
  } catch (error) {
    // The caller has no handle to dispose yet; it releases the renderer, textures and canvas itself.
    detach();
    throw error;
  }

  const compile = async () => {
    // Without the extension three.js warns, and compileAsync would not be any less blocking.
    const parallel = renderer.extensions?.has('KHR_parallel_shader_compile') ?? true;
    if (!parallel || !renderer.compileAsync) {
      renderer.compile?.(scene, camera);
      return;
    }
    const timeout = new Promise((resolve) => setTimeout(resolve, COMPILE_TIMEOUT_MS));
    try {
      await Promise.race([renderer.compileAsync(scene, camera), timeout]);
    } catch (error) {
      log.warn('shaders could not be compiled ahead', error);
    }
  };

  const start = () => {
    started = true;
    log.info('scene ready', { crumbs: crumbs.length });
    sync();
  };

  const handle: RollScene = {
    setScroll(progress) {
      if (progress === scroll) return;
      scroll = progress;
      invalidate();
    },
    setIdle(on) {
      idle = on;
      if (!on) releasePointer();
      log.info(on ? 'idle motion on' : 'idle motion paused');
      sync();
    },
    setInView(next) {
      inView = next;
      sync();
    },
    dispose() {
      if (disposed) return;
      detach();
      for (const g of [sliceGeometry, crumbGeometry, shadowGeometry]) g.dispose();
      for (const m of [faceMaterial, doughMaterial, crumbMaterial, shadowMaterial]) m.dispose();
      for (const t of [faceMap, crustMap, shadowMap]) t.dispose();
      cloud.dispose();
      renderer.dispose();
      // Asking a lost context to lose itself again only prints a warning.
      if (!context.lost) renderer.forceContextLoss();
      canvas.remove();
      log.info('disposed');
    },
  };

  return { handle, compile, start };
}
