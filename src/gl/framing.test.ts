/**
 * The roll stays whole (R5): its projected outline is inside the canvas over the whole range of
 * motion, on the canvas shapes of the nine checked viewports, and it is not made smaller at rest.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BOB, fitAt, fitScales, placeCamera, restView, rollRotation, FOV } from './framing';
import { buildSliceGeometry, hullPoints } from './sliceGeometry';
import { Object3D } from 'three';

/** Canvas sizes measured in the browser, by viewport. */
const CANVASES: [string, number, number][] = [
  ['1920x960', 628, 776],
  ['1440x900', 628, 716],
  ['1280x600', 548, 416],
  ['1024x768', 420, 584],
  ['844x390', 305, 214],
  ['768x1024', 672, 567],
  ['390x844', 342, 355],
  ['360x640', 312, 267],
  ['320x640', 272, 229],
];

const position = buildSliceGeometry().getAttribute('position');
const vertices = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
const ENDS = [-1, -0.5, 0, 0.5, 1];

/** How far out the slice reaches, in canvas half sizes (over 1: cut), across the motion at `scroll`. */
function reach(aspect: number, scroll: number, scale: number): number {
  const view = restView(aspect);
  const camera = new PerspectiveCamera(FOV, aspect, 0.1, 80);
  placeCamera(camera, view.distance);
  camera.updateMatrixWorld();
  const roll = new Object3D();
  const at = new Vector3();
  let far = 0;
  for (const sway of [-1, -0.3, 0.4, 1])
    for (const pointerX of ENDS)
      for (const pointerY of [-1, 1])
        for (const nod of [-1, 1])
          for (const bob of [-BOB, BOB]) {
            roll.rotation.set(...rollRotation(view.tilt, { scroll, sway, nod, pointerX, pointerY }));
            roll.position.y = bob;
            roll.scale.setScalar(scale);
            roll.updateMatrixWorld();
            for (const v of vertices) {
              at.copy(v).applyMatrix4(roll.matrixWorld).project(camera);
              far = Math.max(far, Math.abs(at.x), Math.abs(at.y));
            }
          }
  return far;
}

describe.each(CANVASES)('the canvas at %s', (_name, width, height) => {
  const aspect = width / height;
  const table = fitScales(hullPoints(), aspect);

  it('holds the whole slice from the top of the page to the end of the scroll', () => {
    for (const scroll of [0, 0.08, 0.17, 0.33, 0.5, 0.72, 0.9, 1]) {
      expect(reach(aspect, scroll, fitAt(table, scroll)), `scroll ${scroll}`).toBeLessThanOrEqual(1);
    }
  });

  it('does not make the slice smaller at rest', () => {
    expect(fitAt(table, 0)).toBeGreaterThan(0.97);
  });

  it('never enlarges it, and changes size smoothly with the scroll', () => {
    for (let i = 0; i <= 100; i++) {
      const here = fitAt(table, i / 100);
      expect(here).toBeLessThanOrEqual(1);
      expect(here).toBeGreaterThan(0.6);
      expect(Math.abs(here - fitAt(table, (i + 1) / 100))).toBeLessThan(0.02);
    }
  });
});
