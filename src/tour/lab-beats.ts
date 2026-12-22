// The tour's second half, how it works and how it moves: the ankle, the gripper, the published
// policy walking and taking a push, and the skins on the same walking robot. The simulation runs
// live, tick for tick as in the tests; what the captions say about it is read from it.
import { Box3, Vector3 } from 'three';
import { benchLegPose, type AnkleMicroscope } from '../understand/ankle-microscope.ts';
import { DRIVER_RANGE, jawGapMm, type GripperBench } from '../understand/gripper-bench.ts';
import { cornersOf } from '../scene/fit.ts';
import { ForceArrow } from '../scene/force-arrow.ts';
import { SKINS, type SkinId } from '../skins/catalog.ts';
import { TRAINED_DEFAULT_POSE } from '../robot/poses.ts';
import { SURFACES, TEST_PUSH } from '../app/modes/test-mode.ts';
import { HOME } from '../scene/layout.ts';
import { mjToThree } from '../utils/frames.ts';
import baseline from '../simulation/scenarios/baseline-flat-01.json' with { type: 'json' };
import circle from '../simulation/scenarios/tour-parade.json' with { type: 'json' };
import type { SimulationAdapter } from '../simulation/adapter.ts';
import type { Scenario } from '../simulation/scenario.ts';
import type { Shot } from '../scene/camera-director.ts';
import { PATIENCE, view, wholeRobot, type Beat, type Tour } from './beat.ts';

/** Whole numbers of a fixed width: the caption does not jump while they change. */
const wide = (n: number, digits: number) => String(Math.round(n) || 0).padStart(digits, '\u00a0');
const deg = (r: number) => `${wide((r * 180) / Math.PI, 3)}°`;
/** The direction an authored shot looks from; the tour fits its distance to the free screen. */
const side = ({ position: p, target: t }: Shot): [number, number, number] => [p[0] - t[0], p[1] - t[1], p[2] - t[2]];

/** The left lower leg on the mechanism bench: two motors, two rods, one foot. */
export function ankleBeat(tour: Tour): Beat {
  const { ctx } = tour;
  let micro: AnkleMicroscope | null = null;
  const opening = () => tour.caption('How it works: the ankle has no pitch motor and no roll motor.', 'Two actuators in the calf, two push rods, one foot');
  return {
    id: 'ankle', title: 'The ankle', duration: 11.5,
    enter() {
      const { bench } = ctx;
      opening();
      ctx.pose.display({ ...TRAINED_DEFAULT_POSE, ...benchLegPose('left') });
      micro = ctx.microscope('left');
      micro.attach();
      micro.isolate();
      micro.update();
      const d = tour.reduce ? 0 : 1.7;
      bench.present('left', d);
      bench.apply(1);
      ctx.mount.updateWorldMatrix(true, true);
      const leg = ctx.robot.corners(ctx.robot.parts.filter((p) => /^left_(knee|ankle)/.test(p.body)));
      const shot = view(ctx, leg, side(micro.shot(bench.yaw)));
      bench.apply(d === 0 ? 1 : 0);
      void ctx.camera.goTo(shot, d);
    },
    update(t) {
      const m = micro!, w = (2 * Math.PI) / 4.2, s = Math.max(0, t - 1.8);
      ctx.pose.setJoint('left_ankle_pitch_joint', tour.reduce ? 0.25 : 0.3 * Math.sin(s * w));
      ctx.pose.setJoint('left_ankle_roll_joint', tour.reduce ? 0.07 : 0.085 * Math.sin(s * w * 0.5));
      const r = m.update(), d = m.model.leg.derived;
      if (t < 3.8) opening();
      else if (t < 7.8) tour.caption('Both actuators turn for almost any move of the foot.', `Actuator A ${deg(r.actuators.A)}, B ${deg(r.actuators.B)} · foot pitch ${deg(r.ankle.pitch)}, roll ${deg(r.ankle.roll)} · solved from the CAD`);
      else tour.caption(`Measured on the CAD, the levers explain Menlo’s ${(d.jacobianAB_per_PR[0][0] * 72).toFixed(1)} N·m ankle peak.`, `Pitch lever ${d.jacobianAB_per_PR[0][0].toFixed(2)} × two 36 N·m actuators · rigid-link approximation`);
    },
    exit() {
      ctx.bench.retire(0, () => micro?.detach());
    },
  };
}

/** The gripper of Menlo's newer simulation model on the assembly bench. */
export function gripperBeat(tour: Tour): Beat {
  const { ctx } = tour;
  let grip: GripperBench | null = null, failed = false, since = 0;
  return {
    id: 'gripper', title: 'The gripper', duration: 7,
    async enter() {
      const { visit } = tour, g = ctx.gripper();
      grip = null;
      failed = false;
      since = 0;
      tour.caption('A gripper: one motor, two jaws that stay parallel.', 'From Menlo’s newest simulation model. There is no published CAD of it yet');
      try { await g.load(); } catch { failed = visit === tour.visit; return; }
      if (visit !== tour.visit) return;
      grip = g;
      g.group.visible = true;
      g.setDriver(DRIVER_RANGE[1] * 0.6);
      void ctx.camera.goTo(view(ctx, cornersOf(new Box3().setFromObject(g.group)), side(g.shot())), tour.reduce ? 0 : 1.6);
      ctx.camera.drift(4);
    },
    update(t, dt) {
      if (failed) return true;
      if (!grip) return t > PATIENCE;
      since += dt;
      // Open, shut, open: from where it stands.
      const start = Math.acos(1 - 2 * 0.6);
      if (!tour.reduce) grip.setDriver(DRIVER_RANGE[1] * 0.5 * (1 - Math.cos(start + ((2 * Math.PI) / 2.8) * Math.max(0, since - 1))));
      if (since > 2.2) tour.caption('A gripper: one motor, two jaws that stay parallel.', `Jaw gap ${wide(jawGapMm(grip.driver), 3)} mm · simulation model, no published CAD yet`);
      return since > 6.8;
    },
    exit() {
      if (grip) grip.group.visible = false;
    },
  };
}

// ---------- live physics ----------

/** Takes the simulation from TEST, set to the verified start; returns what gives it back as it was. */
function borrow(sim: SimulationAdapter): () => void {
  const kept = sim.status === 'READY' ? null : sim.captureState(), friction = sim.footFriction;
  sim.setFootFriction(SURFACES.baseline);
  sim.reset({ vx: 0, vy: 0, wz: 0 });
  return () => {
    sim.setFootFriction(friction);
    if (kept) sim.restoreState(kept); else sim.reset({ vx: 0, vy: 0, wz: 0 });
  };
}

/** Plays a scenario in the live simulation, tick for tick, never faster than real time. */
class Run {
  readonly sim: SimulationAdapter;
  private readonly scenario: Scenario;
  private readonly start: number;
  private owed = 0;
  private wall = 0;
  private busy = false;

  constructor(sim: SimulationAdapter, scenario: Scenario) {
    this.sim = sim;
    this.scenario = scenario;
    this.start = sim.handle?.data.time ?? 0;
  }

  get tick(): number { return this.sim.ctrl!.s.tick; }
  get over(): boolean { return this.tick >= this.scenario.ticks; }
  /** Seconds of simulated time. */
  get time(): number { return (this.sim.handle?.data.time ?? 0) - this.start; }
  get fell(): boolean { return this.sim.getControllerMode() === 'FALL_DAMP'; }
  /** Empty at full speed; slow motion is always named. */
  get pace(): string {
    const rate = this.wall > 1 ? this.time / this.wall : 1;
    return rate < 0.9 ? ` · slow motion: ${Math.round(rate * 100)}% of real time on this device` : '';
  }

  step(dt: number): void {
    if (this.over) return;
    this.owed += Math.min(dt, 0.1);
    this.wall += dt;
    if (this.busy) return;
    this.busy = true;
    void this.work().finally(() => { this.busy = false; });
  }

  private async work(): Promise<void> {
    const { sim, scenario } = this, began = performance.now();
    while (this.owed >= 0.02 && !this.over) {
      // The scenario's own schedule, applied before the tick it names (as in the tests).
      const at = this.tick;
      for (const { tick, ...command } of scenario.commands) if (tick === at) sim.setVelocityCommand(command);
      for (const p of scenario.pushes ?? []) if (p.tick === at) sim.applyExternalForce({ body: p.body, dirWorld: p.dir, forceN: p.force, durationS: p.duration, label: TEST_PUSH.label });
      await sim.stepTicks(1);
      this.owed -= 0.02;
      // A slow device runs the scenario slower rather than skipping physics.
      if (performance.now() - began > 12) { this.owed = Math.min(this.owed, 0.02); break; }
    }
  }
}

/** The published walking policy: stand, walk, take a push. */
export function walkBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const scenario = baseline as unknown as Scenario;
  const walk = scenario.commands.find((c) => c.vx > 0)!, push = scenario.pushes![0];
  const arrow = new ForceArrow();
  ctx.stage.scene.add(arrow.group);
  let run: Run | null = null, giveBack: (() => void) | null = null, failed = false, finished = -1;
  return {
    id: 'walk', title: 'Walking', duration: 14.5,
    async enter() {
      const { visit } = tour;
      run = null;
      giveBack = null;
      failed = false;
      finished = -1;
      tour.caption('And now: does it walk? Starting the physics model.', 'MuJoCo 3.3.8 in WebAssembly · Menlo’s model_aug_18_1 walking policy');
      void ctx.camera.goTo(view(ctx, wholeRobot(ctx), [0.72, 0.22, 0.66], { margin: 1.12 }), tour.reduce ? 0 : 1.4);
      try {
        const sim = await ctx.sim();
        if (visit !== tour.visit) return;
        // Keep whatever the visitor had in TEST and give it back afterwards.
        giveBack = borrow(sim);
        run = new Run(sim, scenario);
        ctx.pose.followSim(() => sim.qpos());
        ctx.camera.follow(() => { const q = sim.qpos(); return mjToThree([q[0], q[1], q[2]]).add(ctx.mjFrame.position); });
      } catch {
        if (visit !== tour.visit) return;
        failed = true;
        tour.caption('Live simulation is not available on this device.', 'The physics engine could not start; the rest of the workshop still works');
      }
    },
    update(t, dt) {
      if (failed) return t > 5;
      // The change of state gets a moment on screen before physics starts.
      if (!run || t < 1.8) return false;
      if (run.over) {
        if (finished < 0) finished = t;
        return t - finished > 1.6;
      }
      run.step(dt);
      point(run.sim);
      const state = `Controller: ${run.fell ? 'FALL · DAMP HOLD' : 'POLICY ACTIVE'} · t ${run.time.toFixed(1)} s${run.pace}`;
      if (run.tick < walk.tick) tour.caption('Menlo’s published walking policy, live in this browser.', `${state} · standing at the verified start`);
      else if (run.tick < push.tick) tour.caption('Command: walk forward at 0.5 m/s.', `${state} · 78 inputs, 23 joint targets, every 20 ms`);
      else if (run.tick < push.tick + 40) tour.caption('A push: 150 N for 0.15 s, through the pelvis.', `${state} · logged with time, point and direction`);
      else tour.caption(run.fell ? 'It fell, and the controller switched to its safety hold.' : 'It recovered and kept walking.', run.fell ? `${state} · a fall is a real result` : `${state} · the scenario checked against Menlo’s viewer`);
      return false;
    },
    exit() {
      arrow.visible = false;
      ctx.camera.follow(null);
      giveBack?.();
      giveBack = null;
    },
  };

  /** The arrow of a push, while it acts and shortly after. */
  function point(sim: SimulationAdapter): void {
    const t = sim.handle?.data.time ?? 0;
    const p = sim.perturbations.find((r) => t >= r.startTime - 1e-9 && t <= r.endTime + 0.35);
    arrow.visible = !!p;
    if (!p) return;
    arrow.place(mjToThree(sim.bodyCom(p.body) ?? p.pointWorld).add(ctx.mjFrame.position), mjToThree(p.dirWorld).normalize(), 0.1);
    arrow.opacity = t <= p.endTime ? 1 : 0.3;
  }
}

/** The skins the tour shows, in this order: the turn of the circle suits them. */
export const PARADE: SkinId[] = ['santa', 'tree', 'dinosaur', 'snowman'];

/** The same policy walks a circle, and the robot changes its costume on the way. */
export function skinsBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const EACH = 2.8;
  let run: Run | null = null, giveBack: (() => void) | null = null, on = -1, before = ctx.wardrobe.state.value;
  return {
    id: 'skins', title: 'Skins', duration: EACH * PARADE.length,
    async enter() {
      const { visit } = tour;
      run = null;
      giveBack = null;
      on = -1;
      before = ctx.wardrobe.state.value;
      ctx.wardrobe.setMode('test');
      // Room for a hat and a star above, and for the tail behind.
      const points = wholeRobot(ctx), top = Math.max(...points.map((p) => p.y));
      points.push(new Vector3(HOME.x, top + 0.26, HOME.z));
      tour.caption('And for the holidays: skins.');
      void ctx.camera.goTo(view(ctx, points, [0.78, 0.2, 0.58], { margin: 1.12 }), 0);
      if (tour.reduce) return;
      const sim = await ctx.sim().catch(() => null);
      if (!sim || visit !== tour.visit) return;
      giveBack = borrow(sim);
      run = new Run(sim, circle as unknown as Scenario);
      ctx.pose.followSim(() => sim.qpos());
      ctx.camera.follow(() => { const q = sim.qpos(); return mjToThree([q[0], q[1], q[2]]).add(ctx.mjFrame.position); });
    },
    update(t, dt) {
      const k = Math.floor(t / EACH);
      // Ends before the next physics step starts: TEST gets its state back untouched.
      if (k >= PARADE.length) return true;
      run?.step(dt);
      if (k !== on) {
        on = k;
        ctx.wardrobe.wear(PARADE[k]).catch(() => undefined);
      }
      const { label } = SKINS.find((s) => s.id === PARADE[k])!;
      tour.caption(run?.fell ? 'It fell. That happens, with or without a costume.' : 'And for the holidays: the same robot and the same policy, dressed up.', `${label} · costume only: no mass, no collisions${run?.pace ?? ''}`);
    },
    exit() {
      ctx.camera.follow(null);
      giveBack?.();
      giveBack = null;
      ctx.wardrobe.setMode('watch');
      // Whatever the visitor was wearing goes back on.
      ctx.wardrobe.wear(before.skin).then(() => ctx.wardrobe.setDim(before.dim), () => undefined);
    },
  };
}

