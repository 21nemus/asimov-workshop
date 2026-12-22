// What every skin is built on: the robot's own surface as fitting points, a place to hang things
// on each body, and loose pieces that lag behind the motion like a bell on a spring.
import { Group, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import type { RobotModel } from '../robot/robot-model.ts';
import { fitTube, type Fit, type FitOptions, type Frame } from './fit.ts';
import type { SkinClock } from './fabrics.ts';

/** Samples a triangle list densely enough that no gap between points exceeds `spacing`. */
export function sampleTriangles(position: ArrayLike<number>, index: ArrayLike<number>, spacing: number, out: number[] = []): number[] {
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const longest = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2));
    const n = Math.max(1, Math.ceil(longest / spacing));
    for (let p = 0; p <= n; p++) for (let q = 0; q <= n - p; q++) {
      const s = p / n, t = q / n;
      out.push(position[a] + ux * s + vx * t, position[a + 1] + uy * s + vy * t, position[a + 2] + uz * s + vz * t);
    }
  }
  return out;
}

/** A loose piece: hangs from a pivot and tilts against the pivot's acceleration. */
export class Loose {
  readonly group = new Group();
  /** Current lag in the body's frame, metres of travel per metre of length (clamped). */
  readonly lag = new Vector3();
  private readonly v = new Vector3();
  private readonly last = new Vector3();
  private readonly lastV = new Vector3();
  private seen = 0;
  private readonly tmp = new Vector3();
  private readonly acc = new Vector3();
  private readonly stiffness: number;
  private readonly damping: number;
  private readonly limit: number;

  constructor(pivot: Vector3, opts: { stiffness?: number; damping?: number; limit?: number } = {}) {
    this.group.position.copy(pivot);
    this.stiffness = opts.stiffness ?? 90;
    this.damping = opts.damping ?? 7;
    this.limit = opts.limit ?? 0.12;
  }

  rest(): void {
    this.seen = 0;
    this.lag.set(0, 0, 0);
    this.v.set(0, 0, 0);
    this.group.rotation.set(0, 0, 0);
  }

  update(dt: number, tilt = true): void {
    if (dt <= 0) return;
    const parent = this.group.parent!;
    const p = this.group.getWorldPosition(this.tmp);
    const jump = p.distanceTo(this.last) > 0.25; // a reset or a cut, not motion
    if (this.seen === 0 || jump) { this.last.copy(p); this.lastV.set(0, 0, 0); this.seen = 1; if (jump) this.v.set(0, 0, 0); return; }
    const vel = p.clone().sub(this.last).divideScalar(dt);
    this.last.copy(p);
    if (this.seen === 1) { this.lastV.copy(vel); this.seen = 2; return; }
    this.acc.copy(vel).sub(this.lastV).divideScalar(dt).clampLength(0, 25);
    this.lastV.copy(vel);
    // Into the body's frame (rotation only).
    const m = parent.matrixWorld.elements, a = this.acc;
    const ax = a.x * m[0] + a.y * m[1] + a.z * m[2], ay = a.x * m[4] + a.y * m[5] + a.z * m[6];
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v.x += (-this.stiffness * this.lag.x - this.damping * this.v.x - ax) * h;
      this.v.y += (-this.stiffness * this.lag.y - this.damping * this.v.y - ay) * h;
      this.lag.addScaledVector(this.v, h);
    }
    if (this.lag.length() > this.limit) { this.lag.setLength(this.limit); this.v.multiplyScalar(0.5); }
    // The piece hangs along -z: lagging towards +x turns it about -y, towards +y about +x.
    if (tilt) this.group.rotation.set(this.lag.y, -this.lag.x, 0);
  }
}

export class Costume {
  readonly robot: RobotModel;
  readonly clock: SkinClock;
  /** Everything the costume added to the robot (removed and shown as one). */
  readonly pieces: Object3D[] = [];
  /** Closed cloth surfaces: these stop the pointer reaching the parts underneath. */
  readonly covers: Mesh[] = [];
  readonly loose: Loose[] = [];
  readonly onUpdate: ((dt: number) => void)[] = [];
  private readonly points = new Map<string, number[]>();

  constructor(robot: RobotModel, clock: SkinClock) {
    this.robot = robot;
    this.clock = clock;
  }

  /** The body's outer surface as points in its own frame (metres). */
  surface(body: string): number[] {
    let pts = this.points.get(body);
    if (pts) return pts;
    pts = [];
    const v = new Vector3();
    for (const [key, mesh] of this.robot.meshes) {
      if (key.split('|')[0] !== body) continue;
      const attr = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex()!;
      const local = new Float32Array(attr.count * 3);
      mesh.updateMatrix();
      for (let i = 0; i < attr.count; i++) v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrix).toArray(local, 3 * i);
      // Screws and inserts sit in the parts that hold them; leaving them out also keeps the few
      // that the CAD parks away from their hole from pulling the cloth out of shape.
      for (const p of this.robot.byBody.get(body)!) {
        if (p.range.mesh !== key || p.kind === 'fastener') continue;
        sampleTriangles(local, (index.array as Uint32Array).subarray(p.range.start, p.range.start + p.range.count), 0.008, pts);
      }
    }
    this.points.set(body, pts);
    return pts;
  }

  fit(body: string, f: Frame, opts: FitOptions): Fit {
    return fitTube(this.surface(body), f, opts);
  }

  /** Declares that a free shape hanging on `on` clears `body` between two levels, standing (checked in the tests). */
  shell(_body: string, _on: string, fit: Fit, _from: number, _to: number): Fit {
    return fit;
  }

  /** Frees the fitting points once every garment is cut. */
  finish(): void {
    this.points.clear();
  }

  group(body: string): Group {
    const g = new Group();
    g.name = `skin:${body}`;
    this.robot.rig.body(body).content.add(g);
    this.pieces.push(g);
    return g;
  }

  hang(body: string, pivot: Vector3, opts?: ConstructorParameters<typeof Loose>[1]): Loose {
    const l = new Loose(pivot, opts);
    this.group(body).add(l.group);
    this.loose.push(l);
    return l;
  }

  mesh(parent: Object3D, geometry: BufferGeometry, material: Material, opts: { cover?: boolean; cast?: boolean; offset?: Vector3 } = {}): Mesh {
    const m = new Mesh(geometry, material);
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = true;
    if (opts.offset) m.position.copy(opts.offset).negate();
    parent.add(m);
    if (opts.cover) this.covers.push(m);
    return m;
  }

  setVisible(on: boolean): void {
    for (const p of this.pieces) p.visible = on;
    if (on) for (const l of this.loose) l.rest();
  }
}

export const SIDES = ['left', 'right'] as const;
export type SideName = (typeof SIDES)[number];
