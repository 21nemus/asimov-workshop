// The robot's cables in 3D: each lead a bundle of its real wires along its drawn path, with the
// connectors at its ends. A lead can show in part (as far as it is routed at some step), run out
// to its new length, light up in its bus colour, or shine through the parts that cover it.
import {
  BoxGeometry, CatmullRomCurve3, Color, DynamicDrawUsage, GreaterDepth, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Vector3, type Raycaster,
} from 'three';
import { BUSES, WIRING, isMotorBus, type BusId, type Cable, type Lead } from '../catalog/wiring.ts';
import type { RobotModel } from '../robot/robot-model.ts';
import { PLUGS, SECTIONS, bundle, type Plug } from './cable-geometry.ts';

/** real: the wires' own colours; bus: the bus colour; focus: bright, also through parts; faint: a hint of it. */
export type Look = 'real' | 'bus' | 'focus' | 'faint';

export interface Shown { from: number; to: number; look: Look }

/** How much of a lead is fitted once the steps in `done` are, and whether step `here` works on it. */
export function fitted(lead: Lead, done: (step: string) => boolean, here: string): Shown | null {
  const stages = lead.stages.filter((s) => done(s.step));
  if (!stages.length) return null;
  const now = stages.find((s) => s.step === here && s.do !== 'with');
  // The latest work decides how far a lead reaches.
  const { from, to } = now ?? stages[stages.length - 1];
  return { from, to, look: now ? 'focus' : 'real' };
}

const kindOf = (c: Cable) => (isMotorBus(c.bus) ? 'actuator' : c.id);
/** Length of cable between two rings of the drawn bundle, in metres. */
const STEP = 0.0034;

interface Item {
  cable: Cable;
  lead: Lead;
  /** 0 or 1 where the lead ends in a connector, per end; null for a bare end. */
  plugs: [Plug | null, Plug | null];
  centres: Vector3[];
  mesh: Mesh;
  /** The same lead drawn only where something covers it. */
  through: Mesh;
  perRing: number;
  target: Shown | null;
  now: { from: number; to: number };
}

export class CableSet {
  readonly group = new Group();
  private readonly items: Item[] = [];
  private readonly real = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  private readonly byBus = new Map<BusId, Record<Exclude<Look, 'real'> | 'through', MeshStandardMaterial | MeshBasicMaterial>>();
  private readonly plugMesh: InstancedMesh;
  private moving = false;
  private stale = true;
  private pulse = 0;

  constructor(robot: RobotModel) {
    this.group.name = 'cables';
    this.group.visible = false;
    for (const b of BUSES) {
      const lit = (emissive: number, fat: number, extra = {}) => fatten(new MeshStandardMaterial({ color: b.color, emissive: b.color, emissiveIntensity: emissive, roughness: 0.55, ...extra }), fat);
      this.byBus.set(b.id, {
        bus: lit(0.4, 0.0013),
        focus: lit(0.75, 0.0011),
        faint: lit(0.1, 0, { transparent: true, opacity: 0.22, depthWrite: false }),
        through: fatten(new MeshBasicMaterial({ color: b.color, transparent: true, opacity: 0.42, depthWrite: false, depthFunc: GreaterDepth }), 0.0011),
      });
    }
    for (const cable of WIRING.cables) cable.leads.forEach((lead, k) => {
      const one = cable.leads.length === 1, [a, b] = PLUGS[kindOf(cable)];
      this.items.push(this.build(cable, lead, [one || k === 0 ? a : null, one || k === 1 ? b : null], k));
    });
    this.plugMesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ roughness: 0.55 }), this.items.length * 2);
    this.plugMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.plugMesh.frustumCulled = false;
    this.plugMesh.castShadow = true;
    for (let k = 0; k < this.items.length * 2; k++) this.plugMesh.setColorAt(k, new Color(0xffffff));
    this.group.add(this.plugMesh);
    robot.rig.body('pelvis_link').content.add(this.group);
  }

  private build(cable: Cable, lead: Lead, plugs: Item['plugs'], k: number): Item {
    const pts: Vector3[] = [];
    for (let i = 0; i < lead.path.length; i += 3) pts.push(new Vector3(lead.path[i], lead.path[i + 1], lead.path[i + 2]).divideScalar(1000));
    const curve = new CatmullRomCurve3(pts, false, 'centripetal');
    const centres = curve.getSpacedPoints(Math.max(6, Math.round(curve.getLength() / STEP)));
    const { geometry, perRing } = bundle(centres, SECTIONS[kindOf(cable)]);
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.real), through = new Mesh(geometry, this.byBus.get(cable.bus)!.through);
    mesh.name = `cable:${cable.id}:${k}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = through.visible = false;
    through.renderOrder = 13;
    this.group.add(mesh, through);
    return { cable, lead, plugs, centres, mesh, through, perRing, target: null, now: { from: 0, to: 0 } };
  }

  /**
   * Says what shows of every lead (null: nothing). Leads that grow run out to their new length
   * unless `still`.
   */
  show(what: (cable: Cable, lead: Lead) => Shown | null, still = false): void {
    let any = false;
    for (const it of this.items) {
      const next = what(it.cable, it.lead);
      if (next) {
        any = true;
        if (still || it.target) { if (still) it.now = { from: next.from, to: next.to }; }
        // A lead that appears comes out of the end it is plugged into.
        else if (next.look !== 'focus') it.now = { from: next.from, to: next.to };
        else it.now = next.from > 0 && next.to === 1 ? { from: 1, to: 1 } : { from: next.from, to: next.from };
      }
      it.target = next;
      const looks = this.byBus.get(it.cable.bus)!;
      if (next) it.mesh.material = next.look === 'real' ? this.real : looks[next.look];
      it.mesh.renderOrder = next?.look === 'faint' ? 12 : 0;
      it.mesh.castShadow = next?.look !== 'faint';
    }
    this.group.visible = any;
    this.moving = true;
    this.stale = true;
  }

  hide(): void {
    this.show(() => null, true);
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    if (this.moving) {
      this.moving = false;
      for (const it of this.items) {
        if (!it.target) continue;
        const len = Math.max(0.08, it.cable.drawn / 1000), step = (dt / 1.1) * Math.max(1, 0.35 / len);
        for (const k of ['from', 'to'] as const) {
          const d = it.target[k] - it.now[k];
          if (Math.abs(d) < 1e-4) { it.now[k] = it.target[k]; continue; }
          it.now[k] += Math.sign(d) * Math.min(Math.abs(d), step);
          this.moving = this.stale = true;
        }
      }
    }
    this.pulse += dt;
    const glow = 0.62 + 0.22 * Math.sin(this.pulse * 3.4);
    for (const looks of this.byBus.values()) (looks.focus as MeshStandardMaterial).emissiveIntensity = glow;
    if (this.stale) this.draw();
  }

  private draw(): void {
    this.stale = false;
    const m = new Matrix4(), hidden = new Matrix4().makeScale(0, 0, 0), colour = new Color();
    this.items.forEach((it, i) => {
      const n = it.centres.length - 1, a = Math.round(it.now.from * n), b = Math.round(it.now.to * n);
      const on = !!it.target && b > a;
      it.mesh.visible = on;
      it.through.visible = on && it.target!.look === 'focus';
      if (on) it.mesh.geometry.setDrawRange(a * it.perRing, (b - a) * it.perRing);
      for (const end of [0, 1] as const) {
        const slot = 2 * i + end, plug = it.plugs[end];
        // A connector shows once its end of the lead does; while the lead runs out it rides ahead.
        const tip = end === 0 ? it.now.from : it.now.to;
        const seated = end === 0 ? tip <= 0 : tip >= 1;
        if (!on || !plug || it.target!.look === 'faint') { this.plugMesh.setMatrixAt(slot, hidden); continue; }
        this.place(m, it, end, plug, seated ? null : tip);
        this.plugMesh.setMatrixAt(slot, m);
        this.plugMesh.setColorAt(slot, colour.setHex(plug[3]));
      }
    });
    this.plugMesh.instanceMatrix.needsUpdate = true;
    if (this.plugMesh.instanceColor) this.plugMesh.instanceColor.needsUpdate = true;
  }

  /** A connector in its socket (tip null), or loose at the end of what shows of the lead. */
  private place(out: Matrix4, it: Item, end: 0 | 1, [w, t, l]: Plug, tip: number | null): void {
    const dir = new Vector3(), wide = new Vector3(), at = new Vector3();
    if (tip === null) {
      const e = it.cable.ends[end];
      dir.fromArray(e.out); wide.fromArray(e.wide);
      at.fromArray(e.at).divideScalar(1000).addScaledVector(dir, (l / 2 - 4) / 1000);
    } else {
      const n = it.centres.length - 1, k = Math.min(n, Math.max(0, Math.round(tip * n))), j = end === 0 ? Math.min(n, k + 2) : Math.max(0, k - 2);
      // Points from the connector back along the lead.
      dir.subVectors(it.centres[j], it.centres[k]).normalize();
      wide.set(0, 0, 1).cross(dir);
      if (wide.lengthSq() < 1e-4) wide.set(1, 0, 0);
      at.copy(it.centres[k]).addScaledVector(dir, -(l / 2 - 1) / 1000);
    }
    wide.addScaledVector(dir, -wide.dot(dir)).normalize();
    const thin = new Vector3().crossVectors(dir, wide);
    out.makeBasis(wide.multiplyScalar(w / 1000), thin.multiplyScalar(t / 1000), dir.multiplyScalar(l / 1000)).setPosition(at);
  }

  /** The lead under the pointer. */
  pick(ray: Raycaster): { cable: Cable; lead: Lead; distance: number } | null {
    if (!this.group.visible) return null;
    const hits = ray.intersectObjects(this.items.filter((it) => it.mesh.visible).map((it) => it.mesh), false);
    if (!hits.length) return null;
    const it = this.items.find((x) => x.mesh === hits[0].object)!;
    return { cable: it.cable, lead: it.lead, distance: hits[0].distance };
  }

  /** Points along a lead, in world coordinates (to aim the camera). */
  points(cable: Cable, lead?: Lead): Vector3[] {
    this.group.updateWorldMatrix(true, false);
    return this.items.filter((it) => it.cable === cable && (!lead || it.lead === lead)).flatMap((it) => it.centres.filter((_, k) => k % 6 === 0 || k === it.centres.length - 1).map((p) => p.clone().applyMatrix4(this.group.matrixWorld)));
  }

  /** World position of a cable's end (its socket). */
  socket(cable: Cable, end: 0 | 1): Vector3 {
    this.group.updateWorldMatrix(true, false);
    return new Vector3().fromArray(cable.ends[end].at).divideScalar(1000).applyMatrix4(this.group.matrixWorld);
  }
}

/** Draws a lead thicker than it is by pushing its surface out. */
function fatten<T extends MeshStandardMaterial | MeshBasicMaterial>(m: T, by: number): T {
  if (!by) return m;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${by.toFixed(5)};`);
  };
  m.customProgramCacheKey = () => `fat${by}`;
  return m;
}
