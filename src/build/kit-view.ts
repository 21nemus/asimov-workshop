// The robot taken apart: moves every CAD part from where it is installed to its place on the kit
// sheets and back. The parts are the robot's own, turned and shifted through the per-part state.
import { CatmullRomCurve3, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Ray } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIT } from '../catalog/kit.ts';
import type { PartInfo, RobotModel } from '../robot/robot-model.ts';
import type { Shot } from '../scene/camera-director.ts';
import { fitShot } from '../scene/fit.ts';
import type { Stage } from '../scene/stage.ts';
import { ORANGE, PLUGS, SECTIONS, WHITE, XT30, block, bundle } from './cable-geometry.ts';
import { layoutKit, type KitCell, type KitSheet, type LayPose } from './kit-layout.ts';
import { KitSheets, printFonts } from './kit-sheets.ts';

/** Middle of the layout on the workshop floor. The sheets are read from the front (+X). */
const FLOOR = { x: 0.62, z: 0 };
const PAPER_TOP = 0.002;
const TO_WORLD = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const QUARTER = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const STILL = new Quaternion();

interface Move {
  i: number;
  /** Centre of the part in its body frame. */
  centre: Vector3;
  /** Installed and laid out, both in the world. */
  from: Vector3;
  to: Vector3;
  /** Turn in the body frame once it lies on the sheet. */
  turn: Quaternion;
  toBody: Matrix4;
  delay: number;
  lift: number;
  riders: { i: number; centre: Vector3 }[];
}

/** Seconds the whole flight takes; each part needs FLIGHT of them. */
export const LAYOUT_TIME = 2.6;
const FLIGHT = 1.25;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class KitView {
  readonly group = new Group();
  readonly sheets: KitSheet[];
  readonly paper: KitSheets;
  private readonly robot: RobotModel;
  private readonly poses: LayPose[];
  private moves: Move[] = [];
  private readonly cellOf = new Map<number, { sheet: KitSheet; cell: KitCell }>();
  private t = -1;
  /** The cable pack on its sheet (the CAD has no cables). */
  private readonly cables: Mesh;

  private constructor(robot: RobotModel, poses: LayPose[], density: number, narrow: boolean) {
    this.robot = robot;
    this.poses = poses;
    this.sheets = layoutKit(KIT.modules, poses, narrow);
    this.paper = new KitSheets(this.sheets, density);
    this.group.name = 'kit';
    this.group.position.set(FLOOR.x, 0, FLOOR.z);
    this.group.quaternion.copy(TO_WORLD);
    this.cables = new Mesh(mergeGeometries(this.sheets.flatMap(cablesOn)), new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }));
    this.cables.name = 'kit-cables';
    this.cables.castShadow = this.cables.receiveShadow = true;
    this.group.add(this.paper.group, this.cables);
    this.group.visible = false;
    for (const sheet of this.sheets) for (const cell of sheet.cells) for (const p of cell.places) this.cellOf.set(p.part, { sheet, cell });
    for (const [rider, host] of KIT.riders) { const c = this.cellOf.get(host); if (c) this.cellOf.set(rider, c); }
  }

  static async load(base: string, robot: RobotModel, density: number, narrow: boolean): Promise<KitView> {
    const [{ poses }] = await Promise.all([
      fetch(`${base}robot/lay.json`).then((r) => { if (!r.ok) throw new Error(`kit layout: HTTP ${r.status}`); return r.json() as Promise<{ poses: LayPose[] }>; }),
      printFonts(),
    ]);
    return new KitView(robot, poses, density, narrow);
  }

  /** The field a part lies in (also for the inserts and bearings inside it). */
  fieldOf(p: PartInfo): { sheet: KitSheet; cell: KitCell } | null {
    return this.cellOf.get(p.i) ?? null;
  }

  /** The field under a ray: also for what is not a CAD part. */
  cellAt(ray: Ray): { sheet: KitSheet; cell: KitCell } | null {
    if (ray.direction.y > -1e-3) return null;
    const p = ray.at(-ray.origin.y / ray.direction.y, new Vector3());
    this.group.worldToLocal(p);
    for (const sheet of this.sheets) {
      const x = p.x - sheet.x, z = p.z - sheet.z;
      const cell = sheet.cells.find((c) => Math.abs(x - c.x) < c.w / 2 + 0.01 && z > c.z - c.d / 2 - 0.01 && z < c.z + c.d / 2 + 0.03);
      if (cell) return { sheet, cell };
    }
    return null;
  }

  /** Reads where every part is installed in the robot's current pose. Call before `set`. */
  aim(): void {
    const { robot } = this;
    const world = new Matrix4(), body = new Quaternion(), pos = new Vector3(), scale = new Vector3();
    const frames = new Map<string, { toBody: Matrix4; body: Quaternion; world: Matrix4 }>();
    const frame = (name: string) => {
      let f = frames.get(name);
      if (!f) {
        const content = robot.rig.body(name).content;
        content.updateWorldMatrix(true, false);
        world.copy(content.matrixWorld).decompose(pos, body, scale);
        f = { toBody: world.clone().invert(), body: body.clone(), world: world.clone() };
        frames.set(name, f);
      }
      return f;
    };
    const riders = new Map<number, number[]>();
    for (const [r, h] of KIT.riders) riders.set(h, [...(riders.get(h) ?? []), r]);
    let low = Infinity, high = -Infinity;
    this.moves = [];
    for (const sheet of this.sheets) for (const cell of sheet.cells) for (const place of cell.places) {
      const p = robot.parts[place.part];
      const [qx, qy, qz, qw, , h, , sx, sy, sz] = this.poses[p.i];
      const lay = new Quaternion(qx, qy, qz, qw), shift = new Vector3(sx, sy, sz);
      if (place.quarter) { lay.premultiply(QUARTER); shift.applyQuaternion(QUARTER); }
      const f = frame(p.body);
      const centre = new Vector3(...p.center);
      const to = new Vector3(sheet.x + cell.x + place.x, PAPER_TOP + h / 2, sheet.z + cell.z + place.z).sub(shift).applyQuaternion(TO_WORLD);
      to.x += FLOOR.x;
      to.z += FLOOR.z;
      const from = centre.clone().applyMatrix4(f.world);
      low = Math.min(low, from.y);
      high = Math.max(high, from.y);
      this.moves.push({
        i: p.i, centre, from, to, toBody: f.toBody,
        turn: f.body.clone().invert().multiply(TO_WORLD).multiply(lay),
        delay: 0, lift: 0,
        riders: (riders.get(p.i) ?? []).map((i) => ({ i, centre: new Vector3(...robot.parts[i].center) })),
      });
    }
    // The robot comes apart from the top down; neighbours leave together, bolts first.
    for (const m of this.moves) {
      const height = (m.from.y - low) / Math.max(1e-6, high - low);
      const small = Math.max(...robot.parts[m.i].size) < 0.035;
      m.delay = (LAYOUT_TIME - FLIGHT) * Math.min(1, (1 - height) * 0.86 + (small ? 0 : 0.14));
      m.lift = 0.12 + 0.1 * m.from.distanceTo(m.to);
    }
    this.t = -1;
  }

  /** 0: assembled. 1: laid out on the sheets. */
  set(t: number): void {
    if (t === this.t) return;
    this.t = t;
    const st = this.robot.state;
    const q = new Quaternion(), p = new Vector3(), o = new Vector3(), r = new Vector3();
    for (const m of this.moves) {
      const k = Math.min(1, Math.max(0, (t * LAYOUT_TIME - m.delay) / FLIGHT));
      const e = ease(k);
      p.lerpVectors(m.from, m.to, e);
      p.y += m.lift * Math.sin(Math.PI * e);
      q.slerpQuaternions(STILL, m.turn, e);
      o.copy(p).applyMatrix4(m.toBody).sub(m.centre);
      if (k <= 0) { o.set(0, 0, 0); q.identity(); }
      st.setOffset(m.i, o.x, o.y, o.z);
      st.setTurn(m.i, q.x, q.y, q.z, q.w);
      // What sits inside the part keeps its place in it.
      for (const x of m.riders) {
        r.copy(x.centre).sub(m.centre);
        const rx = r.x, ry = r.y, rz = r.z;
        r.applyQuaternion(q);
        st.setOffset(x.i, o.x + r.x - rx, o.y + r.y - ry, o.z + r.z - rz);
        st.setTurn(x.i, q.x, q.y, q.z, q.w);
      }
    }
    for (const i of KIT.leftOut) st.setVisible(i, t <= 0);
    // The cables come down last.
    const c = Math.min(1, Math.max(0, (t - 0.55) / 0.4));
    this.cables.visible = c > 0;
    this.cables.position.y = 0.35 * (1 - c) ** 3;
  }

  get progress(): number { return Math.max(0, this.t); }

  /** World position of a point on a sheet. */
  point(sheet: KitSheet, x: number, z: number): Vector3 {
    return new Vector3(sheet.x + x, 0, sheet.z + z).applyQuaternion(TO_WORLD).add(new Vector3(FLOOR.x, 0, FLOOR.z));
  }

  /** The camera over one sheet, or over all of them. */
  shot(sheet: KitSheet | null, stage: Stage): Shot {
    const corners = (sheet ? [sheet] : this.sheets).flatMap((s) => [-1, 1].flatMap((i) => [-1, 1].map((j) => this.point(s, (i * s.w) / 2, (j * s.d) / 2))));
    const portrait = stage.freeAspect < 0.9;
    return fitShot(corners, seen(sheet ? 0.4 : portrait ? 0.85 : 0.56), stage.freeArea, { maxFov: portrait ? 90 : 62 });
  }

  /** Close to one field, with its neighbours still in view. */
  closeUp(sheet: KitSheet, cell: KitCell, stage: Stage): Shot {
    const w = Math.max(0.17, cell.w * 0.95), d = Math.max(0.12, cell.d * 1.1);
    return fitShot([-1, 1].flatMap((i) => [-1, 1].map((j) => this.point(sheet, cell.x + i * w, cell.z + j * d))), seen(0.5), stage.freeArea);
  }
}

/** Every cable and connector of a sheet, in the sheet frame of the whole floor. */
function cablesOn(sheet: KitSheet): BufferGeometry[] {
  const out: BufferGeometry[] = [], v = new Vector3();
  for (const cell of sheet.cells) {
    if (!cell.cables) continue;
    const x = sheet.x + cell.x, z = sheet.z + cell.z;
    for (const run of cell.cables.runs) {
      const curve = new CatmullRomCurve3(run.path.map((p) => new Vector3(p[0] + x, p[1] + PAPER_TOP, p[2] + z)), false, 'centripetal');
      const centres = curve.getSpacedPoints(Math.max(4, Math.round(curve.getLength() / 0.005)));
      out.push(bundle(centres, SECTIONS[run.kind]).geometry);
      run.plugs.forEach((on, end) => {
        const plug = PLUGS[run.kind]?.[end];
        if (!on || !plug) return;
        const tip = centres[end ? centres.length - 1 : 0], back = centres[end ? centres.length - 3 : 2];
        v.subVectors(tip, back).setY(0).normalize();
        const m = new Matrix4().makeBasis(new Vector3(v.z, 0, -v.x), new Vector3(0, 1, 0), v.clone());
        out.push(block(plug).applyMatrix4(m.setPosition(tip.clone().addScaledVector(v, plug[2] / 2000 - 0.001).setY(PAPER_TOP + plug[1] / 2000))));
      });
    }
    for (const p of cell.cables.pieces) {
      const at = (dx: number, y: number, dz: number) => new Matrix4().makeTranslation(x + p.x + dx, PAPER_TOP + y, z + p.z + dz);
      if (p.kind === 'xt30') { out.push(block(XT30).applyMatrix4(at(0, 0.0028, 0))); continue; }
      out.push(block([13, 6.2, 18.5, WHITE]).applyMatrix4(at(0, 0.0031, 0)));
      for (const s of [-1, 1]) out.push(block([5.4, 2.2, 13, ORANGE]).applyMatrix4(at(s * 0.0031, 0.0073, 0.0015)));
    }
  }
  return out;
}

/** From the front, tilted by `tilt` radians from straight down. */
const seen = (tilt: number) => new Vector3(Math.sin(tilt), Math.cos(tilt), 0);
