/**
 * GL-free rules of the WebGL stage, ported from ilay-fisher-portfolio `lib/glStageLogic.ts` and
 * `lib/webgl.ts`: when the loop runs, how dense the canvas is and whether WebGL2 exists. It has no
 * three.js import, so the hero can ask before downloading the scene.
 */

/** Everything that decides whether a frame should be requested. */
export interface RunState {
  disposed: boolean;
  /** The canvas intersects the viewport. */
  inView: boolean;
  /** `document.hidden` is false. */
  tabVisible: boolean;
  /** Something moves or changed, so there is a frame worth drawing. */
  dirty: boolean;
}

/** The loop runs only while alive, on screen, in a visible tab and with something to draw. */
export function shouldRun(s: RunState): boolean {
  return !s.disposed && s.inView && s.tabVisible && s.dirty;
}

/** Device pixel ratio clamped to `[1, max]` so fill rate stays bounded on dense screens. */
export function cappedDpr(dpr: number, max = 2): number {
  return Math.min(Math.max(dpr || 1, 1), max);
}

/** True when a WebGL2 context can actually be created (not just when the API exists). */
export function isWebGLAvailable(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    // Give the probe's context back at once; browsers allow only a handful.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}
