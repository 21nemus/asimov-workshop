// Poses the robot for one stage of a guide: which parts are solid, what lights up, units that come
// together, the seven modules pulled apart, or the whole robot hung in the workshop's gantry.
import { CylinderGeometry, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import type { AppContext } from '../app/context.ts';
import { LESSONS } from '../catalog/catalog.ts';
import { boltOf } from '../catalog/bolts.ts';
import { KIT } from '../catalog/kit.ts';
import { WIRING, cableById } from '../catalog/wiring.ts';
import type { PartInfo } from '../robot/robot-model.ts';
import { fitShot } from '../scene/fit.ts';
import { HOME, ZONES } from '../scene/layout.ts';
import { LabelLayer } from '../ui/labels.ts';
import { mjToThree } from '../utils/frames.ts';
import { applyFlights, isSmall, type Flight } from './build-plan.ts';
import type { CableSet } from './cables.ts';
import type { GuideScene } from './guide.ts';

type V3 = [number, number, number];
/** Where each module goes when they are pulled apart (forward, left, up), and its label. */
const MODULES: Record<string, { way: V3; text: string }> = {
  head: { way: [0, 0, 0.3], text: '700' }, torso: { way: [0, 0, 0.17], text: '100' }, pelvis: { way: [0, 0, 0.03], text: '200' },
  'right-arm': { way: [0, -0.2, 0.15], text: '300' }, 'left-arm': { way: [0, 0.2, 0.15], text: '400' },
  'right-leg': { way: [0, -0.13, 0], text: '500' }, 'left-leg': { way: [0, 0.13, 0], text: '600' },
};
/** Seconds: a unit coming together, the modules coming apart, a move into the gantry. */
const PULL = 1.1, HOIST = 1.8;
const HOOK = 2.23;
const smooth = (t: number) => t * t * (3 - 2 * t);

export class GuideView {
  private readonly ctx: AppContext;
  private readonly cables: () => CableSet;
  private labels: LabelLayer | null = null;
  private readonly byName = new Map<string, PartInfo[]>();
  private readonly moduleOf = new Map<number, string>();
  /** The pieces of a unit that is shown apart, and the time in their way back together. */
  private pieces: Flight[] = [];
  private t = 0;
  private end = 0;
  private joined = true;
  private scene: GuideScene | null = null;
  private pull: { from: number; to: number; now: number } = { from: 0, to: 0, now: 0 };
  private hung: { at: Vector3; turn: number; from: { at: Vector3; turn: number }; to: { at: Vector3; turn: number }; t: number } | null = null;
  private straps: Mesh[] = [];

  constructor(ctx: AppContext, cables: () => CableSet) {
    this.ctx = ctx;
    this.cables = cables;
    for (const p of ctx.robot.parts) {
      this.byName.set(p.name, [...(this.byName.get(p.name) ?? []), p]);
      if (p.partNumber && p.partNumber !== p.name) this.byName.set(p.partNumber, [...(this.byName.get(p.partNumber) ?? []), p]);
    }
    for (const m of KIT.modules) for (const r of m.rows) for (const i of r.cad) this.moduleOf.set(i, m.id);
    for (const [rider, host] of KIT.riders) this.moduleOf.set(rider, this.moduleOf.get(host)!);
    for (const i of KIT.leftOut) {
      const { body } = ctx.robot.parts[i];
      this.moduleOf.set(i, `${body.startsWith('left') ? 'left' : 'right'}-${/shoulder|elbow|wrist/.test(body) ? 'arm' : 'leg'}`);
    }
  }

  named = (name: string): PartInfo[] => this.byName.get(name) ?? [];

  /** Every bolt a hex key turns, or every bolt. */
  bolts(match?: (family: string) => boolean): PartInfo[] {
    return this.ctx.robot.parts.filter((p) => {
      const b = p.kind === 'fastener' ? boltOf(p.name, p.size) : null;
      return b && (!match || match(`M${b.thread} ${b.head}`));
    });
  }

  /** What is solid (null: everything), and the way each piece goes when the unit is apart. */
  private solidParts(s: GuideScene): { list: PartInfo[] | null; ways: Map<PartInfo, V3> } {
    const ways = new Map<PartInfo, V3>();
    if (s.solid === 'robot') return { list: null, ways };
    if (s.solid === 'actuators') return { list: WIRING.actuators.map((a) => this.ctx.robot.parts[a.part]), ways };
    if (s.solid === 'bolts') return { list: this.bolts(), ways };
    const list = s.solid.flatMap(this.named);
    for (const [name, way] of Object.entries(s.apart ?? {})) for (const p of this.named(name)) ways.set(p, way);
    for (const [step, name, way] of s.bolts ?? []) {
      const at = LESSONS.flatMap((l) => l.steps).find((x) => x.id === step);
      for (const g of at?.fastenerGroups ?? []) if (g.name === name) for (const i of g.cad) {
        const p = this.ctx.robot.parts[i];
        list.push(p);
        if (way) ways.set(p, way);
      }
    }
    return { list, ways };
  }

  /** Poses the robot; `frame` then points the camera, once the panel beside it is laid out. */
  show(s: GuideScene): void {
    const { ctx } = this;
    const { robot } = ctx, st = robot.state;
    const { list: solid, ways } = this.solidParts(s), keep = solid && new Set(solid.map((p) => p.i));
    const still = ctx.reducedMotion();
    this.scene = s;
    for (const p of robot.parts) {
      const on = !keep || keep.has(p.i);
      st.setVisible(p.i, on);
      st.setGhost(p.i, !on && !isSmall(p) && p.kind !== 'electronics');
      if (!s.modules) st.setOffset(p.i, 0, 0, 0);
    }
    robot.setGhostPass(keep !== null);
    this.hoist(s.gantry, still);
    robot.rig.root.updateWorldMatrix(true, true);

    // The nearest piece goes home first, bolts last.
    const far = Math.max(1e-6, ...[...ways.values()].map((v) => Math.hypot(...v)));
    this.pieces = [...ways].map(([p, way]) => ({ i: p.i, from: this.toBody(p, way), delay: (Math.hypot(...way) / far) * 0.9, dur: 0.8 }));
    this.end = Math.max(0, ...this.pieces.map((f) => f.delay + f.dur));
    this.joined = !this.pieces.length;
    this.t = 0;
    applyFlights(robot, this.pieces, 0);
    this.pull = { from: this.pull.now, to: s.modules ? 1 : 0, now: this.pull.now };
    if (still || !s.modules) { this.pull.from = this.pull.now = this.pull.to; if (s.modules) this.pullModules(1); }

    ctx.highlights.clear('guide-hover');
    ctx.highlights.set('guide', (s.light ?? []).flatMap(this.named).map((p) => p.i), 0.85);
    this.lay();
    this.tag(s);
  }

  /** Whether the unit of this stage is in one piece; null when there is nothing to take apart. */
  get whole(): boolean | null { return this.pieces.length ? this.joined : null; }

  /** Puts the unit together, or takes it apart again. */
  join(on: boolean): void {
    if (!this.pieces.length || on === this.joined) return;
    this.joined = on;
    if (!on) this.cables().hide();
    if (this.ctx.reducedMotion()) { this.t = on ? this.end : 0; applyFlights(this.ctx.robot, this.pieces, this.t); this.lay(); }
    this.frame(1.2);
  }

  /** Cables fit the finished unit, so they show only once it is in one piece. */
  private lay(): void {
    const set = this.cables(), ids = this.scene?.cables;
    if (!ids || !this.joined) { set.hide(); return; }
    set.show((c) => (ids.includes(c.id) ? { from: 0, to: 1, look: 'bus' } : null), this.ctx.reducedMotion());
    set.update(0);
  }

  hide(): void {
    this.cables().hide();
    this.labels?.clear();
    this.pieces = [];
    this.scene = null;
    this.pull = { from: 0, to: 0, now: 0 };
    this.ctx.highlights.clear('guide');
    this.ctx.highlights.clear('guide-hover');
    this.drop();
  }

  light(parts: PartInfo[] | null): void {
    if (parts?.length) this.ctx.highlights.set('guide-hover', parts.map((p) => p.i), 1); else this.ctx.highlights.clear('guide-hover');
  }

  update(dt: number): void {
    const { ctx } = this;
    const goal = this.joined ? this.end : 0;
    if (this.pieces.length && this.t !== goal) {
      // Apart again: the same way backwards, a little faster.
      this.t = this.joined ? Math.min(goal, this.t + dt) : Math.max(0, this.t - dt * 1.4);
      applyFlights(ctx.robot, this.pieces, this.t);
      if (this.t === goal && this.joined) this.lay();
    }
    if (this.pull.now !== this.pull.to) {
      this.pull.now = Math.min(1, this.pull.now + dt / PULL);
      this.pullModules(smooth(this.pull.now));
    }
    if (this.hung && this.hung.t < 1) { this.hung.t = Math.min(1, this.hung.t + dt / HOIST); this.swing(); }
    this.cables().update(dt);
    this.labels?.update(ctx.stage.camera, window.innerWidth, window.innerHeight);
  }

  // ---------- parts ----------
  /** A way in the robot's own directions (forward, left, up), in the frame of the body a part rides on. */
  private toBody(p: PartInfo, way: V3): Vector3 {
    const { rig } = this.ctx.robot, body = rig.body(p.body).content, base = rig.body('pelvis_link').content;
    const q = body.getWorldQuaternion(new Quaternion()).invert().multiply(base.getWorldQuaternion(new Quaternion()));
    return new Vector3(...way).applyQuaternion(q);
  }

  private pullModules(k: number): void {
    const { robot } = this.ctx, ways = new Map<string, Vector3>();
    for (const p of robot.parts) {
      const id = this.moduleOf.get(p.i), way = id && MODULES[id]?.way;
      if (!way) continue;
      const key = `${id}|${p.body}`;
      let v = ways.get(key);
      if (!v) ways.set(key, (v = this.toBody(p, way)));
      robot.state.setOffset(p.i, v.x * k, v.y * k, v.z * k);
    }
  }

  // ---------- the gantry ----------
  /** Lifts the robot over into the gantry, turns it there, or puts it back on the mat. */
  private hoist(to: GuideScene['gantry'], still: boolean): void {
    const { ctx } = this;
    if (!to) { this.drop(); return; }
    const at = new Vector3(ZONES.gantry.x, to.lift, ZONES.gantry.z), turn = (to.turn * Math.PI) / 180;
    const from = this.hung ? { at: this.hung.at.clone(), turn: this.hung.turn } : { at: new Vector3(HOME.x, 0, HOME.z), turn: 0 };
    this.hung = { at: from.at.clone(), turn: from.turn, from, to: { at, turn }, t: still ? 1 : 0 };
    if (!this.straps.length) {
      const slack = ctx.workshop.group.getObjectByName('gantry-strap') as Mesh | undefined;
      for (let k = 0; k < 2; k++) {
        const m = new Mesh(new CylinderGeometry(0.011, 0.011, 1, 8), slack?.material ?? ctx.workshop.materials.darkMetal);
        m.castShadow = true;
        ctx.stage.scene.add(m);
        this.straps.push(m);
      }
    }
    this.swing();
  }

  private slack(show: boolean): void {
    const s: Object3D | undefined = this.ctx.workshop.group.getObjectByName('gantry-strap');
    if (s) s.visible = show;
  }

  /** The robot on its way, and the two straps from the hook to the shackles on its shoulders. */
  private swing(): void {
    const { ctx } = this, h = this.hung!, k = smooth(h.t);
    h.at.lerpVectors(h.from.at, h.to.at, k);
    const away = h.from.at.distanceTo(h.to.at) > 0.5;
    // Clear of the gantry's lower beams on the way in.
    if (away) h.at.y += 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.02));
    h.turn = h.from.turn + (h.to.turn - h.from.turn) * k;
    const m = new Matrix4().makeRotationY(h.turn).setPosition(h.at).multiply(new Matrix4().makeTranslation(-HOME.x, 0, -HOME.z));
    ctx.mount.matrix.copy(m);
    ctx.mount.matrixWorldNeedsUpdate = true;
    ctx.mount.updateWorldMatrix(false, true);
    ctx.lighting.follow(h.at.x, h.at.z);
    const shown = !away || k > 0.93;
    this.slack(!shown);
    const hook = new Vector3(ZONES.gantry.x, HOOK, ZONES.gantry.z), up = new Vector3(0, 1, 0);
    this.named('ASV1_100_07X').slice(0, 2).forEach((p, i) => {
      const strap = this.straps[i];
      strap.visible = shown;
      const end = ctx.robot.partWorldCenter(p), way = hook.clone().sub(end);
      strap.scale.set(1, way.length(), 1);
      strap.position.copy(end).addScaledVector(way, 0.5);
      strap.quaternion.setFromUnitVectors(up, way.normalize());
    });
  }

  private drop(): void {
    if (!this.hung) return;
    const { ctx } = this;
    this.hung = null;
    for (const s of this.straps) s.visible = false;
    this.slack(true);
    ctx.mount.matrix.identity();
    ctx.mount.matrixWorldNeedsUpdate = true;
    ctx.mount.updateWorldMatrix(false, true);
    ctx.lighting.follow(HOME.x, HOME.z);
  }

  // ---------- tags and camera ----------
  private tag(s: GuideScene): void {
    const { ctx } = this;
    const labels = (this.labels ??= new LabelLayer(ctx.ui.root));
    labels.clear();
    const n = s.tags?.length ?? 0;
    s.tags?.forEach(([name, text, sub], k) => {
      const p = this.named(name)[0];
      if (p) labels.add(text, () => ctx.robot.partWorldCenter(p), k % 2 ? 70 : -70, (k - (n - 1) / 2) * 26 - 8, sub);
    });
    if (s.modules) for (const [id, m] of Object.entries(MODULES)) {
      const parts = ctx.robot.parts.filter((p) => this.moduleOf.get(p.i) === id && !isSmall(p));
      const big = parts.reduce((a, b) => (a.size[0] * a.size[1] * a.size[2] > b.size[0] * b.size[1] * b.size[2] ? a : b));
      labels.add(m.text, () => ctx.robot.partWorldCenter(big), m.way[1] < 0 ? -46 : 46, -8, KIT.modules.find((x) => x.id === id)!.title);
    }
  }

  /** A number on every actuator; `done` ones are green. */
  number(done: (id: number) => boolean, next: number | null): void {
    const { ctx } = this;
    const labels = (this.labels ??= new LabelLayer(ctx.ui.root));
    labels.clear();
    for (const a of WIRING.actuators) {
      const p = ctx.robot.parts[a.part], l = labels.add(String(a.id), () => ctx.robot.partWorldCenter(p), 0, 0);
      l.el.classList.add('label3d--id');
      if (done(a.id)) l.el.classList.add('label3d--done');
      if (a.id === next) l.el.classList.add('label3d--next');
    }
  }

  frame(camera: number): void {
    const { ctx } = this, s = this.scene!;
    const { robot, stage } = ctx;
    const { list: solid } = this.solidParts(s);
    const big = s.solid === 'robot' || s.solid === 'bolts' || s.solid === 'actuators';
    const list = s.frame ? s.frame.flatMap(this.named) : big ? robot.parts.filter((p) => !isSmall(p)) : solid!;
    // Measured where things are going to be, not where they are on the way there.
    if (this.pieces.length) applyFlights(robot, this.pieces, this.joined ? this.end : 0);
    if (s.modules) this.pullModules(1);
    const points = robot.corners(list);
    if (this.pieces.length) applyFlights(robot, this.pieces, this.t);
    if (s.modules) this.pullModules(smooth(this.pull.now));
    if (s.gantry) { const m = this.arrival(); for (const p of points) p.applyMatrix4(m); }
    if (this.joined) for (const id of s.cables ?? []) { const c = cableById(id); if (c) points.push(...this.cables().points(c)); }
    const from = mjToThree(s.from);
    if (s.gantry) from.applyAxisAngle(new Vector3(0, 1, 0), (s.gantry.turn * Math.PI) / 180);
    void ctx.camera.goTo(fitShot(points, from, stage.freeArea, { fov: ctx.camera.lens, margin: big ? 1.04 : 1.2 }), camera);
  }

  /** From where the robot is now to where the gantry will hold it. */
  private arrival(): Matrix4 {
    const h = this.hung!, place = (at: Vector3, turn: number) => new Matrix4().makeRotationY(turn).setPosition(at);
    return place(h.to.at, h.to.turn).multiply(place(h.at, h.turn).invert());
  }
}
