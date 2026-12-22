// Frames a set of points exactly: the closest camera on a given line of sight that keeps all of
// them inside the part of the screen the interface leaves free, centred there.
import { Vector3, type Box3 } from 'three';
import type { Shot } from './camera-director.ts';

/** The part of the screen a subject may fill, in canvas heights: size, and the bars along its top and bottom edge. */
export interface FreeArea { w: number; h: number; top?: number; bottom?: number }

export interface FitOptions {
  /** Vertical field of view to start with, and the widest one allowed (degrees). */
  fov?: number;
  maxFov?: number;
  /** Highest the camera may go (the ceiling). */
  maxY?: number;
  /** Free border around the points: 1 is none. */
  margin?: number;
  /** False: the view turns about the subject even when it looks down on it (default: about the floor then). */
  floor?: boolean;
}

/** The eight corners of a box: enough to keep what it holds in view. */
export const cornersOf = ({ min, max }: Box3): Vector3[] =>
  [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))));

/**
 * @param points what has to be in view (world)
 * @param from   unit vector from the subject to the camera
 * @param free   the free screen area (Stage.freeArea)
 */
export function fitShot(points: Vector3[], from: Vector3, free: FreeArea, { fov = 36, maxFov = 62, maxY = 2.75, margin = 1.05, floor: down = true }: FitOptions = {}): Shot {
  const back = from.clone().normalize();
  const right = new Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const middle = points.reduce((s, p) => s.add(p), new Vector3()).divideScalar(points.length);
  const v = new Vector3();
  const { top = 0, bottom = 0 } = free, tall = Math.max(0.15, free.h - top - bottom);
  for (let angle = fov; ; angle += 1) {
    const k = Math.tan((angle * Math.PI) / 360);
    const target = middle.clone();
    let r = 2;
    for (let n = 0; n < 40; n++) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of points) {
        v.copy(p).sub(target);
        // Screen position in half canvas heights.
        const depth = Math.max(0.05, r - v.dot(back)) * k;
        const x = v.dot(right) / depth, y = v.dot(up) / depth;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      target.addScaledVector(right, ((x0 + x1) / 2) * k * r).addScaledVector(up, ((y0 + y1) / 2 - (bottom - top)) * k * r);
      r *= Math.min(1.6, Math.max(0.6, margin * Math.max((x1 - x0) / 2 / free.w, (y1 - y0) / 2 / tall)));
    }
    const eye = target.clone().addScaledVector(back, r);
    if (eye.y > maxY && angle < maxFov) continue;
    // Looking down on things that lie on the floor: orbit about the floor. In a low shot that point
    // is far behind the subject, beyond the reach of the orbit, so the subject stays the centre.
    const floor = down && back.y > 0.2 ? eye.y / back.y : Infinity;
    if (floor < r * 1.5) target.copy(eye).addScaledVector(back, -floor);
    return { position: [eye.x, eye.y, eye.z], target: [target.x, target.y, target.z], fov: angle, exact: true };
  }
}
