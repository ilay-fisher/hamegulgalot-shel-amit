/**
 * The hero's WebGL scene (DECISIONS D2, D19): one rolled slice, crumbs flying around it and a contact
 * shadow on a transparent canvas. The stage duties (capped DPR, resize, pause off screen or in a
 * hidden tab, context loss, disposal) are ported from ilay-fisher-portfolio `lib/glStage.ts`.
 *
 * Imported only through a dynamic import, so three.js stays out of the entry bundle. It draws on
 * demand: a frame is requested only while something moves. State is mirrored to `data-*` attributes
 * of the container for the e2e tests.
 */
import {
  Color,
  DirectionalLight,
  DodecahedronGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  type Camera,
} from 'three';
import { createLogger } from '../lib/logger';
import { isAtRest, SPRING_SOFT, springStep, type SpringState } from '../lib/spring';
import { crumbCount, crumbPosition, layoutCrumbs } from './crumbs';
import { buildSliceGeometry } from './sliceGeometry';
import { HALF_HEIGHT, HALF_WIDTH } from './spiral';
import { cappedDpr, shouldRun } from './stageLogic';
import { doughTexture, faceColourTexture, faceRoughTexture, shadowTexture } from './textures';

const log = createLogger('rollscene');

const FOV = 26;
/** Room left around the oval for the crumbs, in scene units. */
const CRUMB_ROOM = 0.55;

/** The part of `WebGLRenderer` the scene uses, so tests can pass a fake. */
export interface RendererLike {
  render(scene: Scene, camera: Camera): void;
  setSize(width: number, height: number, updateStyle: boolean): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
  forceContextLoss(): void;
}

/** Options for {@link createRollScene}. */
export interface RollSceneOptions {
  /** Element that sizes the canvas; the canvas is appended to it. */
  container: HTMLElement;
  /** Delay before the slice enters, so the words arrive first. */
  enterDelayMs?: number;
  /** The browser dropped the context: show the still. */
  onContextLost?: () => void;
  /** Replaced in tests. Returns null when no context can be made. */
  createRenderer?: (canvas: HTMLCanvasElement) => RendererLike | null;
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
function lumpy<T extends DodecahedronGeometry>(geometry: T): T {
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    const f = 0.72 + 0.56 * (n - Math.floor(n));
    at.setXYZ(i, x * f, y * f, z * f);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Builds and starts the scene, or returns null when WebGL2 cannot be used (show the still). */
export function createRollScene(opts: RollSceneOptions): RollScene | null {
  const { container } = opts;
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
  return mount(opts, canvas, renderer);
}

function mount(opts: RollSceneOptions, canvas: HTMLCanvasElement, renderer: RendererLike): RollScene {
  const { container } = opts;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);

  scene.add(new HemisphereLight(0xfff6e8, 0x9a7650, 1.75));
  const key = new DirectionalLight(0xffedd2, 1.85);
  key.position.set(-4, 5, 6);
  const rim = new DirectionalLight(0xfff2dc, 1.3);
  rim.position.set(5, 2, -2);
  scene.add(key, rim);

  const faceMap = faceColourTexture();
  const roughMap = faceRoughTexture();
  const doughMap = doughTexture();
  const shadowMap = shadowTexture();
  const sliceGeometry = buildSliceGeometry();
  const faceMaterial = new MeshStandardMaterial({
    map: faceMap,
    roughnessMap: roughMap,
    bumpMap: roughMap,
    bumpScale: 4,
    roughness: 0.92,
  });
  const doughMaterial = new MeshStandardMaterial({ map: doughMap, bumpMap: doughMap, bumpScale: 3, roughness: 0.96 });
  const slice = new Mesh(sliceGeometry, [faceMaterial, doughMaterial]);
  const roll = new Group();
  roll.add(slice);
  scene.add(roll);

  const crumbs = layoutCrumbs(crumbCount(window.innerWidth));
  const crumbGeometry = lumpy(new DodecahedronGeometry(1, 0));
  const crumbMaterial = new MeshStandardMaterial({ roughness: 0.95, flatShading: true });
  const cloud = new InstancedMesh(crumbGeometry, crumbMaterial, crumbs.length);
  cloud.frustumCulled = false;
  const dark = new Color('#3d231b');
  const cream = new Color('#e3c48f');
  crumbs.forEach((c, i) => cloud.setColorAt(i, c.cream ? cream : dark));
  scene.add(cloud);

  const shadowGeometry = new PlaneGeometry(1, 1);
  const shadowMaterial = new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  let disposed = false;
  let inView = true;
  let tabVisible = !document.hidden;
  let idle = true;
  let changed = true;
  let raf = 0;
  let last: number | null = null;
  let frame = 0;
  let clock = 0;
  let waited = 0;
  let scroll = 0;
  let tilt = 0.55;
  let viewHalfWidth = 3;
  let viewHalfHeight = 3;
  let entrance: SpringState = { x: 0, v: 0 };
  let pointerX: SpringState = { x: 0, v: 0 };
  let pointerY: SpringState = { x: 0, v: 0 };
  const pointer = { x: 0, y: 0, active: false };
  const dummy = new Object3D();

  const pointerAtRest = () => isAtRest(pointerX, pointer.x, 0.002) && isAtRest(pointerY, pointer.y, 0.002);
  const entered = () => entrance.x === 1 && entrance.v === 0;

  function draw(dt: number): void {
    if (idle) clock += dt;
    if (!entered()) {
      waited += dt * 1000;
      if (waited >= (opts.enterDelayMs ?? 0)) entrance = springStep(entrance, 1, dt, SPRING_SOFT);
      if (isAtRest(entrance, 1, 0.002)) entrance = { x: 1, v: 0 };
    }
    pointerX = springStep(pointerX, pointer.x, dt, SPRING_SOFT);
    pointerY = springStep(pointerY, pointer.y, dt, SPRING_SOFT);

    const e = entrance.x;
    const away = 1 - e;
    // Two slow waves: the idle turn, and a smaller nod at another pace.
    const idleYaw = 0.24 * Math.sin(clock * 0.5);
    const scrollYaw = 1.05 * scroll;
    roll.rotation.set(
      -0.2 + 0.34 * scroll + 0.05 * Math.sin(clock * 0.37) - 0.1 * pointerY.x,
      -0.5 + idleYaw + scrollYaw + 0.14 * pointerX.x - 0.3 * away,
      tilt + 0.22 * scroll - 0.55 * away,
    );
    roll.position.y = 0.07 * Math.sin(clock * 0.8) - 0.9 * away;
    roll.scale.setScalar(0.84 + 0.16 * e);

    // Pointer position on the plane of the slice, for the crumbs to move away from.
    const px = pointerX.x * viewHalfWidth;
    const py = pointerY.x * viewHalfHeight;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    crumbs.forEach((c, i) => {
      const p = crumbPosition(c, clock, scroll * 0.9 - away * 0.8);
      let x = p.x * cos - p.y * sin;
      let y = p.x * sin + p.y * cos;
      if (pointer.active) {
        const d = Math.hypot(x - px, y - py);
        if (d < 1 && d > 0.001) {
          const push = ((1 - d) * 0.45) / d;
          x += (x - px) * push;
          y += (y - py) * push;
        }
      }
      dummy.position.set(x + pointerX.x * p.z * 0.12, y + pointerY.x * p.z * 0.12, p.z);
      dummy.rotation.set(c.phase + clock * c.speed * 5, c.phase * 2 + clock * c.speed * 3, 0);
      // A crumb shrinks away before it reaches the edge of the canvas, so none is ever cut in half.
      const edge = Math.max(Math.abs(x) / viewHalfWidth, Math.abs(y - 0.1) / viewHalfHeight);
      const inside = Math.min(1, Math.max(0, (0.96 - edge) / 0.1));
      dummy.scale.set(c.size, c.size * 0.72, c.size * 0.85).multiplyScalar(e * inside);
      dummy.updateMatrix();
      cloud.setMatrixAt(i, dummy.matrix);
    });
    cloud.instanceMatrix.needsUpdate = true;

    const lowest = Math.abs(Math.sin(tilt)) * HALF_WIDTH + Math.cos(tilt) * HALF_HEIGHT;
    shadow.position.set(0.15, -lowest - 0.28, -0.1);
    shadow.scale.set(HALF_WIDTH * 2 * (0.82 - roll.position.y * 0.3), 1.9, 1);
    shadowMaterial.opacity = e;

    canvas.style.opacity = String(Math.min(1, Math.max(0, e * 1.8)));
    renderer.render(scene, camera);
    frame += 1;
    container.dataset.frame = String(frame);
    container.dataset.rollIdle = idleYaw.toFixed(4);
    container.dataset.rollScroll = scrollYaw.toFixed(3);
  }

  const dirty = () => idle || changed || !entered() || !pointerAtRest();
  const wanted = () => shouldRun({ disposed, inView, tabVisible, dirty: dirty() });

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
    // A wide box gets a flatter slice, a tall one a steeper slice, so it stays large in both.
    tilt = aspect > 1.45 ? 0.24 : aspect > 1 ? 0.4 : 0.6;
    const a = HALF_WIDTH + CRUMB_ROOM * 0.7;
    const b = HALF_HEIGHT + CRUMB_ROOM;
    const needX = Math.hypot(a * Math.cos(tilt), b * Math.sin(tilt));
    const needY = Math.hypot(a * Math.sin(tilt), b * Math.cos(tilt)) + 0.2;
    const half = Math.tan((FOV * Math.PI) / 360);
    const distance = Math.max(needY / half, needX / (half * aspect));
    viewHalfHeight = distance * half;
    viewHalfWidth = viewHalfHeight * aspect;
    camera.aspect = aspect;
    camera.position.set(0, distance * 0.2, distance * 0.98);
    camera.lookAt(0, -0.1, 0);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(cappedDpr(window.devicePixelRatio));
    renderer.setSize(width, height, false);
    log.debug('resize', { width, height });
    invalidate();
  }

  const onPointer = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const clamp = (v: number) => Math.min(1, Math.max(-1, v));
    pointer.x = clamp(((event.clientX - box.left) / box.width) * 2 - 1);
    pointer.y = clamp(1 - ((event.clientY - box.top) / box.height) * 2);
    pointer.active = true;
    sync();
  };
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
  if (finePointer) window.addEventListener('pointermove', onPointer, { passive: true });

  const onVisibility = () => {
    tabVisible = !document.hidden;
    sync();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const onLost = (event: Event) => {
    event.preventDefault();
    log.warn('context lost');
    inView = false;
    sync();
    opts.onContextLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost);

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

  container.dataset.crumbs = String(crumbs.length);
  resize();
  log.info('scene ready', { crumbs: crumbs.length });

  return {
    setScroll(progress) {
      if (progress === scroll) return;
      scroll = progress;
      invalidate();
    },
    setIdle(on) {
      idle = on;
      log.info(on ? 'idle motion on' : 'idle motion paused');
      sync();
    },
    setInView(next) {
      inView = next;
      sync();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      sync();
      sizes?.disconnect();
      visibility?.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      for (const g of [sliceGeometry, crumbGeometry, shadowGeometry]) g.dispose();
      for (const m of [faceMaterial, doughMaterial, crumbMaterial, shadowMaterial]) m.dispose();
      for (const t of [faceMap, roughMap, doughMap, shadowMap]) t.dispose();
      cloud.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      log.info('disposed');
    },
  };
}
