/**
 * How the roll sits in its canvas (R5): the camera for a canvas shape, the pose of the slice over its
 * motion, and how far it has to shrink while the page scrolls so that no edge of the canvas cuts it.
 * The scene draws with these and the tests project the slice with them.
 */
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { HALF_HEIGHT, HALF_WIDTH } from './rollOutline';
import { scrollYaw } from './stageLogic';
import { THICKNESS } from './sliceGeometry';

export const FOV = 26;
/** Room left around the oval for the crumbs, in scene units. */
const CRUMB_ROOM = 0.55;
/** The swings of the idle motion and of the pointer, in radians, and of the bob, in scene units. */
export const IDLE_YAW = 0.2;
export const LEAN = 0.14;
const IDLE_NOD = 0.04;
const PITCH = 0.1;
export const BOB = 0.07;

/** Where the motion stands. Each of the four inputs beside the scroll runs from -1 to 1. */
export interface Pose {
  /** Scroll progress through the hero, 0 to 1. */
  scroll: number;
  /** The slow idle turn. */
  sway: number;
  /** The slow idle nod. */
  nod: number;
  pointerX: number;
  pointerY: number;
  /** How far the slice still is from its place while it enters, 1 to 0. */
  away?: number;
}

/** Rotation of the slice (x, y, z) for a resting tilt and a place in the motion. */
export function rollRotation(tilt: number, { scroll, sway, nod, pointerX, pointerY, away = 0 }: Pose): [number, number, number] {
  return [
    0.2 - 0.12 * scroll + IDLE_NOD * nod - PITCH * pointerY,
    // At rest a slight three-quarter view: the face leads and the crust shows how thick the slice is.
    -0.48 + IDLE_YAW * sway + scrollYaw(scroll) + LEAN * pointerX - 0.3 * away,
    tilt + 0.16 * scroll - 0.55 * away,
  ];
}

/** Resting tilt and camera distance for a canvas of this shape (width over height). */
export function restView(aspect: number): { tilt: number; distance: number } {
  // A wide box gets a flatter slice, a tall one a steeper slice, so it stays large in both.
  const tilt = aspect > 1.45 ? 0.2 : aspect > 1 ? 0.34 : 0.52;
  const a = HALF_WIDTH + CRUMB_ROOM * 0.7;
  const b = HALF_HEIGHT + CRUMB_ROOM + THICKNESS * 0.18;
  const needX = Math.hypot(a * Math.cos(tilt), b * Math.sin(tilt));
  const needY = Math.hypot(a * Math.sin(tilt), b * Math.cos(tilt)) + 0.2;
  const half = Math.tan((FOV * Math.PI) / 360);
  return { tilt, distance: Math.max(needY / half, needX / (half * aspect)) };
}

/** Puts the camera at its distance, a little above the slice. */
export function placeCamera(camera: PerspectiveCamera, distance: number): void {
  camera.position.set(0, distance * 0.2, distance * 0.98);
  camera.lookAt(0, -0.1, 0);
  camera.updateProjectionMatrix();
}

/** Scroll steps of the table of {@link fitScales}. */
const STEPS = 20;
/** Share of the canvas the slice may reach, which also covers what lies between two samples. */
const MARGIN = 0.98;

/**
 * The largest scale, at most 1, at which every point of the slice stays inside the canvas whatever
 * the idle motion and the pointer do, for evenly spaced scroll positions from 0 to 1. The camera does
 * not move with it, so the slice keeps its size wherever it already fits.
 */
export function fitScales(points: readonly Vector3[], aspect: number): number[] {
  const { tilt, distance } = restView(aspect);
  const camera = new PerspectiveCamera(FOV, aspect, 0.1, 80);
  placeCamera(camera, distance);
  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  const tall = Math.tan((FOV * Math.PI) / 360) * MARGIN;
  const sides: [axis: 'x' | 'y', half: number][] = [
    ['x', tall * aspect],
    ['y', tall],
  ];
  // The camera sees the bobbing centre here; a point of the slice is `centre + scale * arm`.
  const centres = [-BOB, BOB].map((y) => new Vector3(0, y, 0).applyMatrix4(view));
  const turn = new Euler();
  const arm = new Vector3();
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    let scale = 1;
    // The turn and the lean add up in one angle, the nod and the pointer pitch in another.
    for (const yaw of [-1, -0.5, 0, 0.5, 1])
      for (const pitch of [-1, 1]) {
        const pose = { scroll: step / STEPS, sway: yaw, pointerX: yaw, nod: pitch, pointerY: -pitch };
        turn.set(...rollRotation(tilt, pose));
        for (const point of points) {
          arm.copy(point).applyEuler(turn).transformDirection(view).multiplyScalar(point.length());
          for (const centre of centres)
            for (const [axis, half] of sides)
              for (const side of [1, -1]) {
                // side * (centre + scale * arm) <= half * depth, solved for the scale.
                const grows = side * arm[axis] + half * arm.z;
                if (grows > 0) scale = Math.min(scale, (-half * centre.z - side * centre[axis]) / grows);
              }
        }
      }
    return scale;
  });
}

/** The scale for a scroll progress, between the steps of the table. */
export function fitAt(table: readonly number[], scroll: number): number {
  const at = Math.min(1, Math.max(0, scroll)) * (table.length - 1);
  const low = Math.floor(at);
  const high = Math.min(low + 1, table.length - 1);
  return table[low]! + (table[high]! - table[low]!) * (at - low);
}
