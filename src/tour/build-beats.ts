// The tour's first half, an owner's way through BUILD: the robot, its kit on the floor, the left
// leg going together with its cables, every cable at once, and the first start in the gantry.
import type { Vector3 } from 'three';
import { AFTER } from '../build/commission.ts';
import { applyBuildState, applyFlights, applyGlass, planFlights, planModule, type Flight, type ModulePlan } from '../build/build-plan.ts';
import { fitted } from '../build/cables.ts';
import { GuideView } from '../build/guide-view.ts';
import { LAYOUT_TIME, type KitView } from '../build/kit-view.ts';
import { LESSONS, lesson } from '../catalog/catalog.ts';
import { KIT } from '../catalog/kit.ts';
import { BUSES, WIRING, chains, isMotorBus, type BusId, type Cable } from '../catalog/wiring.ts';
import { TRAINED_DEFAULT_POSE } from '../robot/poses.ts';
import { HOME } from '../scene/layout.ts';
import { LabelLayer } from '../ui/labels.ts';
import { PATIENCE, smooth, view, wholeRobot, type Beat, type Tour } from './beat.ts';

const count = (n: number) => n.toLocaleString('en');

/** The robot on its mat. It keeps its eyes on whoever is watching. */
export function robotBeat(tour: Tour): Beat {
  const { ctx } = tour;
  return {
    id: 'robot', title: 'The robot', duration: 7,
    enter() {
      tour.caption('This is Asimov 1, Menlo Research’s open-source humanoid.', `Drawn from the published CAD: ${count(ctx.robot.parts.length)} parts on ${WIRING.actuators.length} powered joints`);
      void ctx.camera.goTo(view(ctx, wholeRobot(ctx), [0.76, 0.24, 0.6]), tour.reduce ? 0 : 1.2);
      ctx.camera.drift(5);
    },
    update(t) {
      if (tour.reduce) return;
      const eye = ctx.camera.camera.position, yaw = Math.atan2(HOME.z - eye.z, eye.x - HOME.x);
      // It looks ahead again before it comes apart.
      ctx.pose.setJoint('neck_yaw_joint', Math.min(1.1, Math.max(-1.1, yaw)) * (smooth(0.9, 2.3, t) - smooth(5.8, 6.8, t)));
    },
    exit() {},
  };
}

/** The robot comes apart onto the kit sheets, the checklist fills up, and it goes back together. */
export function kitBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const FOCUS = 'left-leg';
  /** Seconds after the kit has arrived: down to the left leg's sheet, and back up. */
  const DIVE = 4, BACK = 7.6, REBUILD = 2.1;
  const rows = KIT.modules.flatMap((m) => m.rows.map((r) => ({ id: r.id, own: m.id === FOCUS })));
  const own = rows.filter((r) => r.own);
  // Ticks appear here and there on the floor, then down the left leg's list.
  const plan = [
    ...rows.filter((r) => !r.own).map((r, k) => ({ id: r.id, at: 2.5 + ((k * 0.61803) % 1) * 4.5 })),
    ...own.map((r, k) => ({ id: r.id, at: DIVE + 0.8 + (k / own.length) * 2.4 })),
  ].sort((a, b) => a.at - b.at);
  const ticked = new Set<string>();
  let kit: KitView | null = null, failed = false, k = 0, stage = 0, robotAt: Vector3[] = [];
  return {
    id: 'kit', title: 'Your kit', duration: BACK + REBUILD + 0.6,
    async enter() {
      const { visit } = tour;
      kit = null;
      failed = false;
      k = stage = 0;
      ticked.clear();
      tour.caption('It starts as a kit. BUILD lays out every part, module by module.', `${rows.length} items on ${KIT.modules.length} sheets, bolts and cables included`);
      robotAt = wholeRobot(ctx);
      let loaded: KitView;
      try { loaded = await ctx.kit(); } catch { failed = visit === tour.visit; return; }
      if (visit !== tour.visit) return;
      kit = loaded;
      kit.aim();
      kit.set(0);
      kit.group.visible = true;
      kit.paper.mark(() => false, true);
      ctx.contact.visible = false;
      ctx.lighting.follow(0.62, 0, 2.3);
      void ctx.camera.goTo(kit.shot(null, ctx.stage), tour.reduce ? 0 : 2.2);
    },
    update(t, dt) {
      if (failed) return true;
      if (!kit) return t > PATIENCE;
      k += dt;
      const out = tour.reduce ? Number(k < BACK) : k < BACK ? k / LAYOUT_TIME : 1 - (k - BACK) / REBUILD;
      kit.set(Math.min(1, Math.max(0, out)));
      const before = ticked.size;
      while (ticked.size < plan.length && plan[ticked.size].at <= k) ticked.add(plan[ticked.size].id);
      if (ticked.size > before) kit.paper.mark((id) => ticked.has(id));
      kit.paper.update(dt);
      if (stage === 0 && k > DIVE) {
        stage = 1;
        const sheet = kit.sheets.find((s) => s.module.id === FOCUS)!, at = kit.point(sheet, 0, 0);
        tour.caption('Tick off what you have found.', `The left leg: ${own.length} items, down to the last washer`);
        void ctx.camera.goTo(kit.shot(sheet, ctx.stage), tour.reduce ? 0 : 1.1);
        ctx.lighting.follow(at.x, at.z, 1.05);
      }
      if (stage === 1 && k > BACK - 0.4) {
        stage = 2;
        tour.caption('Every part has its place.', 'The parts of the published CAD, going back where they belong');
        void ctx.camera.goTo(view(ctx, robotAt, [0.8, 0.24, 0.55]), tour.reduce ? 0 : 1.9);
        ctx.lighting.follow(HOME.x, HOME.z, 2.3);
      }
      return k > BACK + REBUILD + 0.5;
    },
    exit() {
      if (kit) kit.group.visible = false;
    },
  };
}

/** The left leg in its documented steps, with the cables each step fits. */
export function assemblyBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const { robot } = ctx;
  // The camera goes in for the cable of one step, and out again.
  const PACE = 0.66, CABLE_STEP = 'left-leg/09', LOOK = 3.3, IN = 0.85;
  let plan: ModulePlan | null = null, starts: number[] = [], index = -2, since = 0, flights: Flight[] = [], whole = false, cable = 0;
  // Measured with every part in its place: the leg, and the two actuators the cable joins.
  let leg: Vector3[] = [], joined: Vector3[] = [];
  const others = new Map<number, string>(), none = new Set<string>(), all = new Set(['rest']);
  const calf = robot.parts.findIndex((p) => p.name === 'ASV1_600_10C');
  /** The cables fitted after step k. That one cable waits for the camera, lights up, then shows its real wires. */
  const lay = (k: number) => {
    const here = plan!.steps[k]?.step.id ?? '', done = new Set(plan!.steps.slice(0, k + 1).map((s) => s.step.id));
    if (here === CABLE_STEP && cable === 0) done.delete(here);
    // The calf turns to glass: the cable runs inside it.
    if (here === CABLE_STEP && cable > 0) { robot.state.setVisible(calf, false); robot.state.setGhost(calf, true); }
    ctx.cables().show((_, lead) => fitted(lead, (s) => done.has(s), cable === 1 ? here : ''), tour.reduce);
  };
  const look = (points: Vector3[], from: [number, number, number], margin: number, seconds: number) => {
    void ctx.camera.goTo(view(ctx, points, from, { margin }), tour.reduce ? 0 : seconds);
    ctx.camera.drift(-3);
  };
  const go = (k: number) => {
    const p = plan!, sp = p.steps[k], was = p.steps[index];
    index = k;
    since = 0;
    applyBuildState(robot, p, k, none, others);
    flights = sp && !tour.reduce ? planFlights(robot, p, sp, 2.6) : [];
    applyFlights(robot, flights, 0);
    cable = tour.reduce ? 2 : 0;
    lay(k);
    if (sp?.step.id === CABLE_STEP) look(joined, [-0.8, 0.2, -0.56], 1.3, IN);
    else if (was?.step.id === CABLE_STEP) look(leg, [0.02, 0.24, -1], 1.12, 0.9);
    if (!sp) tour.caption(`Then the build: the left leg, in Asimov’s ${p.steps.length} documented steps.`, 'With the tools, the bolts and the warnings for each one');
    else if (sp.step.id === CABLE_STEP) tour.caption('Each step shows the cables it needs.', `Step ${sp.step.n}: a 100 mm cable joins actuators 5 and 6, the two that move the ankle`);
    else tour.caption(`The left leg, in Asimov’s ${p.steps.length} documented steps.`, `Step ${sp.step.n}: ${sp.step.title}`);
  };
  return {
    id: 'assembly', title: 'Assembly', duration: 0.9 + 13 * PACE + LOOK + 2.6,
    enter() {
      plan ??= planModule(robot, lesson('left-leg'));
      const p = plan;
      for (let i = 0; i < robot.parts.length; i++) if (!p.members.has(i)) others.set(i, 'rest');
      starts = [];
      let t = 0.9;
      for (const s of p.steps) { starts.push(t); t += s.step.id === CABLE_STEP ? LOOK : PACE; }
      whole = false;
      robot.setGhostPass(true);
      index = -2;
      go(-1);
      leg = robot.corners([...p.members].map((i) => robot.parts[i]));
      joined = robot.corners(WIRING.actuators.filter((a) => a.id === 5 || a.id === 6).map((a) => robot.parts[a.part]));
      look(leg, [0.6, 0.26, -0.76], 1.12, 1.3);
    },
    update(t, dt) {
      const k = starts.filter((s) => t >= s).length - 1;
      since += dt;
      if (k > index) go(k);
      else if (flights.length) applyFlights(robot, flights, since);
      if (cable < 2 && since >= (cable ? IN + 0.9 : IN)) { cable++; lay(index); }
      ctx.cables().update(dt);
      if (!whole && t > starts[starts.length - 1] + PACE + 0.4) {
        // Done: the rest of the robot comes back out of the haze.
        whole = true;
        applyBuildState(robot, plan!, plan!.steps.length - 1, all, others);
        tour.caption(`All ${LESSONS.reduce((n, l) => n + l.steps.length, 0)} documented steps are in BUILD.`, 'Legs, pelvis, arms, torso and head, with a link to Asimov’s own page for each step');
        void ctx.camera.goTo(view(ctx, wholeRobot(ctx), [0.66, 0.22, -0.72]), tour.reduce ? 0 : 1.2);
      }
    },
    exit() {
      ctx.cables().hide();
    },
  };
}

/** Numbers on all actuators, then the cables run out from the boards, one group after another. */
export function cablesBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const NUMBERS = 0.5, RUN = 3, EACH = 1.05, LINK = 0.13;
  let labels: LabelLayer | null = null, numbered = 0, shown = 0, group = -1;
  // Each limb is a group of its own; the short power, data and sound cables come last, together.
  const limbs = BUSES.filter((b) => isMotorBus(b.id)), rest = BUSES.filter((b) => !isMotorBus(b.id));
  const groups: { label: string; ids: string; buses: BusId[] }[] = [
    ...limbs.map((b) => {
      const ids = WIRING.cables.filter((c) => c.bus === b.id).flatMap((c) => c.ends.flatMap((e) => (e.actuator === undefined ? [] : [e.actuator])));
      return { label: b.label, ids: `actuators ${Math.min(...ids)} to ${Math.max(...ids)}`, buses: [b.id] };
    }),
    { label: rest.map((b) => b.label).join(', ').toLowerCase().replace(/^./, (c) => c.toUpperCase()), ids: 'the cables between the boards', buses: rest.map((b) => b.id) },
  ];
  const queue: { cable: Cable; group: number; at: number }[] = groups.flatMap((g, k) => g.buses.flatMap((b) => chains(b).flat()).map((l, n) => ({ cable: l.cable, group: k, at: RUN + k * EACH + n * LINK })));
  const END = RUN + groups.length * EACH + 0.4;
  const busOf = (id: number) => WIRING.cables.find((c) => c.ends.some((e) => e.actuator === id))!.bus;
  const tags = new Map<BusId, HTMLElement[]>();
  return {
    id: 'cables', title: 'Cables', duration: END + 2.4,
    enter() {
      numbered = shown = 0;
      group = -1;
      labels ??= new LabelLayer(ctx.ui.root);
      tags.clear();
      applyGlass(ctx.robot);
      tour.caption('Every actuator gets its own number before you build.', `${WIRING.actuators.length} actuators, IDs 1 to ${WIRING.actuators.length}: BUILD walks you through setting them`);
      void ctx.camera.goTo(view(ctx, wholeRobot(ctx), [0.77, 0.4, -0.64]), tour.reduce ? 0 : 1.2);
      ctx.camera.drift(6);
    },
    update(t, dt) {
      const ids = tour.reduce ? 25 : Math.min(25, Math.floor(Math.max(0, t - NUMBERS) / 0.075));
      for (; numbered < ids; numbered++) {
        const a = WIRING.actuators.find((x) => x.id === numbered + 1)!, part = ctx.robot.parts[a.part];
        const { el } = labels!.add(String(a.id), () => ctx.robot.partWorldCenter(part), 0, 0), bus = busOf(a.id);
        el.classList.add('label3d--id');
        el.style.setProperty('--bus', `#${BUSES.find((b) => b.id === bus)!.color.toString(16).padStart(6, '0')}`);
        tags.set(bus, [...(tags.get(bus) ?? []), el]);
      }
      const out = queue.filter((q) => t >= q.at), now = t > END ? groups.length : out.length ? out[out.length - 1].group : -1;
      if (out.length !== shown || now !== group) {
        const look = new Map(out.map((q) => [q.cable, q.group === now ? 'focus' : 'bus'] as const));
        ctx.cables().show((c) => (look.has(c) ? { from: 0, to: 1, look: look.get(c)! } : null), tour.reduce);
        shown = out.length;
        if (now !== group) {
          group = now;
          // Only the numbers of the limb at hand stay: they would hide its cables otherwise.
          for (const [bus, els] of tags) for (const el of els) el.classList.toggle('label3d--off', !groups[now]?.buses.includes(bus));
          if (now === groups.length) tour.caption(`${WIRING.cables.length} cables, each with its two ends, its length and its step.`, 'Ends and lengths: Asimov’s open wiring lists · paths: our approximation');
          else tour.caption('Then the cables: every limb is one chain, from the power board outwards.', `${groups[now].label}: ${groups[now].ids}`);
        }
      }
      ctx.cables().update(dt);
      labels!.update(ctx.stage.camera, window.innerWidth, window.innerHeight);
    },
    exit() {
      ctx.cables().hide();
      labels?.clear();
    },
  };
}

/** The finished robot hangs in the gantry while its joints are moved one after another. */
export function gantryBeat(tour: Tour): Beat {
  const { ctx } = tour;
  const scene = AFTER.stages.find((s) => s.id === 'calibrate')!.scene;
  const CHECK = 2.3, EACH = 0.15, MOVE = 0.75;
  let guide: GuideView | null = null, lit = 0, hangs = false;
  // The joint of every actuator, by ID. The two at each ankle share their two motions.
  const joints = WIRING.actuators.map((a) => ({
    ...a, joint: `${a.name.toLowerCase().replace(/ a$/, ' pitch').replace(/ b$/, ' roll').replaceAll(' ', '_')}_joint`,
  })).sort((a, b) => a.id - b.id);
  return {
    id: 'gantry', title: 'First start', duration: CHECK + joints.length * EACH + 1.2,
    enter() {
      guide ??= new GuideView(ctx, ctx.cables);
      lit = 0;
      hangs = false;
      tour.caption('After the build: calibrate all 25 joints, then the first start.', 'It hangs in the gantry for this. The moves you see here are only an illustration');
      guide.show({ ...scene, solid: 'robot' });
      guide.frame(tour.reduce ? 0 : 1.8);
    },
    update(t, dt) {
      guide!.update(dt);
      const id = t < CHECK ? 0 : Math.floor((t - CHECK) / EACH) + 1;
      if (id !== lit) {
        lit = id;
        const a = joints[id - 1];
        if (a) ctx.highlights.set('watch', [a.part], 1); else ctx.highlights.clear('watch');
      }
      if (tour.reduce || t < CHECK - 0.2) return;
      if (!hangs) { hangs = true; ctx.pose.hang(0); }
      joints.forEach(({ joint }, k) => {
        const s = (t - CHECK - k * EACH) / MOVE;
        // The straps hold the torso, so the waist stays where it is.
        if (s < 0 || s > 1.2 || joint === 'waist_yaw_joint') return;
        ctx.pose.setJoint(joint, (TRAINED_DEFAULT_POSE[joint] ?? 0) + (s < 1 ? 0.17 * Math.sin(2 * Math.PI * s) * Math.sin(Math.PI * s) : 0));
      });
    },
    exit() {
      guide?.hide();
    },
  };
}
