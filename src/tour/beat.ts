// The guided tour is a list of beats. Each takes over the real workshop for a few seconds, drives
// the same objects the other areas use, and leaves nothing behind: nothing in it is a recording.
import { Vector3 } from 'three';
import type { AppContext } from '../app/context.ts';
import { isSmall } from '../build/build-plan.ts';
import type { Shot } from '../scene/camera-director.ts';
import { fitShot, type FitOptions } from '../scene/fit.ts';

/** What every beat gets from the tour. */
export interface Tour {
  readonly ctx: AppContext;
  /** Reduced motion: cuts instead of moves, and things stand still where motion is not the point. */
  readonly reduce: boolean;
  /** Counts the beats entered so far: after waiting for something, a beat checks it is still its turn. */
  readonly visit: number;
  caption(text: string, small?: string): void;
}

/** How long a beat waits for its files before the tour moves on, in seconds. */
export const PATIENCE = 15;

export interface Beat {
  id: string;
  title: string;
  /** Planned length in seconds. */
  duration: number;
  enter(): void | Promise<void>;
  /** True: finished. False: not yet, whatever the plan says. Nothing: it ends after `duration`. */
  update(t: number, dt: number): boolean | void;
  /** Puts away what the beat brought. The tour then makes the robot whole again. */
  exit(): void;
}

/** 0 before `a`, 1 after `b`, eased in between. */
export const smooth = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** The closest view of these points from a direction that keeps clear of the caption. */
export function view(ctx: AppContext, points: Vector3[], from: [number, number, number], opts: FitOptions = {}): Shot {
  return fitShot(points, new Vector3(...from), ctx.stage.freeArea, { fov: ctx.camera.lens, floor: false, ...opts });
}

/** What has to be in view to see the whole robot as it stands now. */
export function wholeRobot(ctx: AppContext): Vector3[] {
  ctx.robot.rig.root.updateWorldMatrix(true, true);
  return ctx.robot.corners(ctx.robot.parts.filter((p) => !isSmall(p)));
}
