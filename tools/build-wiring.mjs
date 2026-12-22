// Every cable of the robot, from Asimov's open lists (electrical/wiring, CERN-OHL-S-2.0) and the
// cable steps of the assembly guide, with a drawn route for each.
//   ends, lengths, connectors   SOURCE SPEC (the lists)
//   ports on the power board    SOURCE SPEC (its KiCad layout), placed on the CAD board
//   sockets on the actuators    CAD DERIVED (measured on the mesh, tools/actuator-ports.mjs)
//   the way between them        APPROXIMATION (tools/route.mjs)
// Paths are in the pelvis frame, millimetres, with the robot in its standing pose.
// Usage: npm run wiring  (writes src/data/wiring.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Quaternion, Vector3 } from 'three';
import { loadCad } from './cad-mesh.mjs';
import { actuatorPorts } from './actuator-ports.mjs';
import { CableSpace, lengthOf, settle, simplify } from './route.mjs';
import { RobotRig } from '../src/robot/rig.ts';
import { TRAINED_DEFAULT_POSE, standOnFloor } from '../src/robot/poses.ts';

const DIR = '.reference-cache/asimov-1@844a6e6/';
const LISTS = ['electrical/wiring/motor-wires.csv', 'electrical/wiring/misc-wires.csv'];
const BOARD = 'electrical/rpu/power_distribution/board/board.kicad_pcb';
const pins = JSON.parse(readFileSync('references/pins.json', 'utf8')).sources.find((s) => s.id === 'asimov-1@wiring');
const lessons = JSON.parse(readFileSync('src/data/lessons.json', 'utf8')).lessons;
const read = (f) => {
  const bytes = readFileSync(DIR + f), hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== pins.files[f].sha256) throw new Error(`${f} is not the pinned file`);
  return bytes.toString('utf8');
};

// ---------- the lists ----------
const rows = LISTS.flatMap((file) => read(file).trim().split(/\r?\n/).slice(1).map((line, k) => {
  const [a, b, mm, endA, endB, qty] = line.split(',').map((x) => x.trim());
  return { file, row: k + 2, a, b, mm: Number(mm), endA, endB, qty: Number(qty), used: false };
}));
const take = (a, b, mm) => {
  const r = rows.find((x) => !x.used && ((x.a === a && x.b === b) || (x.a === b && x.b === a)) && x.mm === mm);
  if (!r) throw new Error(`the lists have no ${a} - ${b}, ${mm} mm`);
  r.used = true;
  return { file: r.file, row: r.row };
};

// ---------- the robot, standing ----------
const cad = await loadCad();
const rig = new RobotRig();
standOnFloor(rig, TRAINED_DEFAULT_POSE);
const pelvis = rig.body('pelvis_link').content.matrixWorld.clone().invert();
const frames = new Map(rig.bodies.map((b) => [b.def.name, pelvis.clone().multiply(b.content.matrixWorld)]));
const place = (body, at, out, wide) => ({ at: at.clone().applyMatrix4(frames.get(body)), out: out.clone().transformDirection(frames.get(body)), wide: wide.clone().transformDirection(frames.get(body)) });
const bodies = [...frames.keys()];
const solids = cad.parts.map((p, i) => {
  const points = cad.points(i), m = frames.get(p.body), v = new Vector3();
  for (let k = 0; k < points.length; k += 3) v.fromArray(points, k).applyMatrix4(m).toArray(points, k);
  return { body: bodies.indexOf(p.body), points };
});

// ---------- actuators ----------
/** ID -> joint; the two ankle actuators drive their joint through rods and have none of their own. */
const LEG = (s, base) => [[base, `${s}_hip_pitch`, 'Hip Pitch'], [base + 1, `${s}_hip_roll`, 'Hip Roll'], [base + 2, `${s}_hip_yaw`, 'Hip Yaw'], [base + 3, `${s}_knee`, 'Knee'], [base + 4, null, 'Ankle A'], [base + 5, null, 'Ankle B']];
const ARM = (s, base) => [[base, `${s}_shoulder_pitch`, 'Shoulder Pitch'], [base + 1, `${s}_shoulder_roll`, 'Shoulder Roll'], [base + 2, `${s}_shoulder_yaw`, 'Shoulder Yaw'], [base + 3, `${s}_elbow`, 'Elbow'], [base + 4, `${s}_wrist_yaw`, 'Wrist Yaw']];
const side = (name, list) => list.map(([id, joint, label]) => ({ id, joint, name: `${name} ${label}` }));
const actuators = [
  ...side('Left', LEG('left', 1)), ...side('Right', LEG('right', 7)), ...side('Left', ARM('left', 13)), ...side('Right', ARM('right', 18)),
  { id: 23, joint: 'waist_yaw', name: 'Waist Yaw' }, { id: 24, joint: 'neck_yaw', name: 'Neck Yaw' }, { id: 25, joint: 'neck_pitch', name: 'Neck Pitch' },
];
// The part of each: the guide names the ID next to the part number in the step that places it.
const PART = { 1: 83, 2: 86, 3: 783, 4: 788, 5: 796, 6: 797, 7: 84, 8: 85, 9: 558, 10: 563, 11: 571, 12: 572, 13: 1122, 14: 383, 15: 385, 16: 387, 17: 388, 18: 1123, 19: 223, 20: 225, 21: 227, 22: 228, 23: 82, 24: 1019, 25: 13 };
for (const a of actuators) {
  a.part = PART[a.id];
  const p = cad.parts[a.part];
  if (p.kind !== 'actuator') throw new Error(`part ${a.part} is not an actuator`);
  let axis = new Vector3(1, 0, 0);
  if (a.joint) {
    const b = rig.bodies.find((x) => x.joint?.name === `${a.joint}_joint`);
    axis = new Vector3(...b.joint.axis).applyQuaternion(b.content.getWorldQuaternion(new Quaternion())).applyQuaternion(rig.body(p.body).content.getWorldQuaternion(new Quaternion()).invert());
  }
  const found = actuatorPorts(cad.points(a.part), p.model, axis);
  a.model = p.model;
  a.ports = found.ports.map((q) => place(p.body, q.at, q.out, q.wide));
  if (found.type === 'face') a.shaft = [found.hole, found.front].map((q) => q.clone().applyMatrix4(frames.get(p.body)));
}
const actuator = (id) => actuators.find((a) => a.id === id);

// ---------- boards ----------
/** Port on the power board: KiCad millimetres from the board's centre, x right and y down seen from above; the notch (y < 0) opens to the robot's front. */
const kicad = read(BOARD);
const footprint = (ref) => {
  const i = kicad.indexOf(`(property "Reference" "${ref}"`), start = kicad.lastIndexOf('\n\t(footprint ', i);
  const at = kicad.slice(start, i).match(/\n\t\t\(at ([-\d.]+) ([-\d.]+)(?: ([-\d.]+))?\)/), value = kicad.slice(i).match(/\(property "Value" "([^"]*)"/)[1];
  return { x: Number(at[1]) - 152.5, y: Number(at[2]) - 97.325, value };
};
const board = (part) => cad.parts[part];
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const pdb = (ref, wide, dy = 0, z = 0.0637) => {
  const f = footprint(ref), c = board(1124).center;
  return { ...place('waist_yaw_link', new Vector3(c[0] - (f.y + dy) / 1000, c[1] - f.x / 1000, z), Z, wide), net: f.value };
};
/** Position in a board's own frame, millimetres from its centre. */
const on = (part, x, y, z, out, wide) => place(board(part).body, new Vector3(...board(part).center).add(new Vector3(x, y, z).divideScalar(1000)), new Vector3(...out), wide);
const PORTS = {
  LL: { ...pdb('J104', X), name: 'LL', board: 'Power board' }, RL: { ...pdb('J105', X), name: 'RL', board: 'Power board' }, NP: { ...pdb('J106', X), name: 'NP', board: 'Power board' },
  LA: { ...pdb('J107', Y), name: 'LA', board: 'Power board' }, W: { ...pdb('J115', Y), name: 'W', board: 'Power board' }, RA: { ...pdb('J109', X), name: 'RA', board: 'Power board' }, NY: { ...pdb('J112', X), name: 'NY', board: 'Power board' },
  battery: { ...pdb('J113', Y, 0, 0.0745), name: 'battery input', board: 'Power board' },
  headPower: { ...pdb('J108', X, -2.5, 0.0652), name: 'head power', board: 'Power board' },
  fan: { ...pdb('J119', X, 3.75, 0.0618), name: '5 V output', board: 'Power board' },
  rj45: { ...on(1028, 39.6, 0, 9.5, [0, 0, 1], Y), name: 'Ethernet', board: 'Motion Control Board' },
  headXt30: { ...on(14, 41.6, -25.5, 4.2, [0, 0, 1], X), name: 'power input', board: 'Head Board' },
  headUsbC: { ...on(14, -40.2, 36, -3, [0, 0, 1], X), name: 'USB-C', board: 'Head Board' },
  headHat: { ...on(14, -14.4, 29.2, 0.8, [0, 0, 1], X), name: 'Media Hat port', board: 'Head Board' },
  headSpeaker: { ...on(14, -14.4, -29.6, 0.8, [0, 0, 1], X), name: 'speaker port', board: 'Head Board' },
  hat: { ...on(15, 14.7, 21.3, 8.6, [0, 0, 1], Y), name: 'JST port', board: 'Media Hat' },
  piEthernet: { ...on(8, -44.5, 17.6, 2.5, [-1, 0, 0], Y), name: 'Ethernet', board: 'Raspberry Pi 5' },
  piUsb: { ...on(8, -44.5, -1.9, 6, [-1, 0, 0], Y), name: 'USB', board: 'Raspberry Pi 5' },
  piUsbCamera: { ...on(8, -44.5, -19.8, 6, [-1, 0, 0], Y), name: 'USB', board: 'Raspberry Pi 5' },
  camera: { ...on(7, -11, -7, -14, [-1, 0, 0], Y), name: 'port', board: 'Camera' },
  batteryLead: { ...on(1021, -30, 25, -45, [0, 0, -1], Y), name: 'its own lead', board: 'Battery' },
  fanLead: { ...on(1027, -14, -20, 0, [0, -1, 0], X), name: 'its own lead', board: 'RPU fan' },
  speaker: { ...on(1023, -24, -12, 13, [-0.8, 0, 0.6], Y), name: 'terminals', board: 'Speaker' },
};
for (const [k, p] of Object.entries({ LL: 'LEFT_LEG', RL: 'RIGHT_LEG', NP: 'NECK_PITCH', LA: 'LEFT_ARM', W: 'WAIST', RA: 'RIGHT_ARM', NY: 'NECK_YAW', battery: 'BATT_IN', headPower: 'BATT_HEAD', fan: '5V_OUT' })) {
  if (PORTS[k].net !== p) throw new Error(`port ${k}: the board calls it ${PORTS[k].net}`);
}

// ---------- the cables ----------
// `ends`: a port name, or [actuator, socket]; socket null: whichever makes the shorter way.
// Each lead has the stages it goes through in the guide's steps: [step, what is done, from, to].
//   what   'plug:a', 'plug:b', 'plug:ab' (which end goes in), 'route' (led through a part, ends
//          loose), 'join' (soldered or clamped to the other lead), 'with' (arrives on a unit)
//   from, to   how much of the lead shows then, as a share of its length; a function of the
//          settled cable where that depends on what is there already
const HEAD = 'Head Compute Unit Setup', RPU = 'RPU Setup';
const cables = [];
const add = (c) => cables.push({ joins: null, name: null, ...c });
/** Share of the lead up to where it leaves the given bodies, and a hand's width of loose end. */
const until = (names, loose = 0.03) => (lead) => {
  const k = lead.points.findIndex((q, i) => i > 2 && !names.includes(bodies[space.bodyNear(q)]));
  return k < 0 ? 1 : Math.min(1, (lengthOf(lead.points.slice(0, k + 1)) + loose) / lengthOf(lead.points));
};
/** The same, counted from the lead's far end. */
const after = (names, loose = 0.03) => (lead) => 1 - until(names, loose)({ points: [...lead.points].reverse() });
for (const [s, name, base, port] of [['left', 'Left', 1, 'LL'], ['right', 'Right', 7, 'RL']]) {
  const leg = `${s}-leg`, bus = leg, [pitch, roll, join] = s === 'left' ? ['pelvis/02', 'pelvis/06', 'pelvis/08'] : ['pelvis/03', 'pelvis/05', 'pelvis/07'];
  add({ id: `${base}-${port}`, bus, ends: [[base, null], port], leads: [{ mm: 300, source: take('RPU', `${name} Hip Pitch`, 300), stages: [['pelvis/04', 'plug:a', 0, until(['pelvis_link'], 0.05)], ['torso/06', 'route', 0, 0.85], ['torso/07', 'plug:b', 0, 1]] }] });
  add({ id: `${base}-${base + 1}`, bus, ends: [[base, null], [base + 1, 1]], leads: [{ mm: 200, source: take(`${name} Hip Pitch`, `${name} Hip Roll`, 200), stages: [[pitch, 'plug:a', 0, until(['pelvis_link'])], [roll, 'plug:b', 0, 1]] }] });
  add({ id: `${base + 1}-${base + 2}`, bus, joins: 'solder', ends: [[base + 1, 0], [base + 2, 0]], leads: [
    { mm: 180, source: take(`${name} Hip Roll`, 'SOLDER', 180), stages: [[roll, 'plug:a', 0, 1], [join, 'join', 0, 1]] },
    { mm: 280, source: take(`${name} Hip Yaw`, 'SOLDER', 280), stages: [[`${leg}/01`, 'plug:b', after([`${s}_hip_yaw_link`], 0.02), 1], [`${leg}/07`, 'route', 0, 1], [join, 'join', 0, 1]] },
  ] });
  add({ id: `${base + 2}-${base + 3}`, bus, ends: [[base + 2, 1], [base + 3, null]], leads: [{ mm: 150, source: take(`${name} Hip Yaw`, `${name} Knee`, 150), stages: [[`${leg}/01`, 'plug:a', 0, 0.35], [`${leg}/02`, 'route', 0, 0.8], [`${leg}/03`, 'plug:b', 0, 1]] }] });
  add({ id: `${base + 3}-${base + 4}`, bus, ends: [[base + 3, null], [base + 4, null]], leads: [{ mm: 100, source: take(`${name} Knee`, `${name} Ankle A`, 100), stages: [[`${leg}/10`, 'plug:ab', 0, 1]] }] });
  add({ id: `${base + 4}-${base + 5}`, bus, ends: [[base + 4, null], [base + 5, null]], leads: [{ mm: 100, source: take(`${name} Ankle A`, `${name} Ankle B`, 100), stages: [[`${leg}/09`, 'plug:ab', 0, 1]] }] });
}
for (const [s, name, base, port] of [['left', 'Left', 13, 'LA'], ['right', 'Right', 18, 'RA']]) {
  const arm = `${s}-arm`, bus = arm;
  add({ id: `${base}-${port}`, bus, ends: [[base, 1], port], leads: [{ mm: 400, source: take('RPU', `${name} Shoulder Pitch`, 400), stages: [['torso/07', 'plug:ab', 0, 1]] }] });
  add({ id: `${base}-${base + 1}`, bus, joins: 'solder', ends: [[base, 0], [base + 1, null]], leads: [
    { mm: 180, source: take(`${name} Shoulder Pitch`, 'SOLDER', 180), stages: [[`${arm}/02`, 'plug:a', 0, 1], [`${arm}/07`, 'join', 0, 1]] },
    { mm: 100, source: take(`${name} Shoulder Roll`, 'SOLDER', 100), stages: [[`${arm}/07`, 'plug:b', 0, 1]] },
  ] });
  add({ id: `${base + 1}-${base + 2}`, bus, ends: [[base + 1, null], [base + 2, 1]], leads: [{ mm: 100, source: take(`${name} Shoulder Roll`, `${name} Shoulder Yaw`, 100), stages: [[`${arm}/05`, 'plug:ab', 0, 1]] }] });
  add({ id: `${base + 2}-${base + 3}`, bus, joins: 'WAGO', ends: [[base + 2, 0], [base + 3, null]], leads: [
    { mm: 180, source: take(`${name} Shoulder Yaw`, 'WAGO', 180), stages: [[`${arm}/05`, 'plug:a', 0, until([`${s}_shoulder_roll_link`], 0.02)], [`${arm}/08`, 'route', 0, 1], [`${arm}/13`, 'join', 0, 1]] },
    { mm: 100, source: take(`${name} Elbow`, 'WAGO', 100), stages: [[`${arm}/09`, 'plug:b', 0, 1], [`${arm}/13`, 'join', 0, 1]] },
  ] });
  add({ id: `${base + 3}-${base + 4}`, bus, ends: [[base + 3, null], [base + 4, null]], leads: [{ mm: 230, source: take(`${name} Elbow`, `${name} Wrist Yaw`, 230), stages: [[`${arm}/09`, 'plug:a', 0, 0.6], [`${arm}/12`, 'plug:b', 0, 1]] }] });
}
add({ id: '23-W', bus: 'waist-neck', ends: [[23, null], 'W'], leads: [{ mm: 300, source: take('RPU', 'Waist Yaw', 300), stages: [['pelvis/04', 'plug:a', 0, until(['pelvis_link'], 0.05)], ['torso/06', 'route', 0, 0.85], ['torso/07', 'plug:b', 0, 1]] }] });
add({ id: '24-NY', bus: 'waist-neck', ends: [[24, null], 'NY'], leads: [{ mm: 600, source: take('RPU', 'Neck Yaw', 600), stages: [['torso/03', 'plug:a', 0, 0.6], ['torso/07', 'plug:b', 0, 1]] }] });
add({ id: '24-25', bus: 'waist-neck', ends: [[24, null], [25, null]], leads: [{ mm: 200, source: take('Neck Yaw', 'Neck Pitch', 200), stages: [['torso/03', 'plug:a', 0, until(['waist_yaw_link'])], ['torso/08', 'plug:b', 0, 1]] }] });
add({ id: '25-NP', bus: 'waist-neck', ends: [[25, null], 'NP'], leads: [{ mm: 600, source: take('RPU', 'Neck Pitch', 600), stages: [['torso/03', 'route', after(['waist_yaw_link']), 0.75], ['torso/09', 'plug:ab', 0, 1]] }] });
// Computers, power, sound.
add({ id: 'ethernet', bus: 'data', name: 'Ethernet cable', ends: ['piEthernet', 'rj45'], leads: [{ mm: 1000, source: take('RPU', 'RPI', 1000), stages: [[HEAD, 'plug:a', 0, 1], ['torso/03', 'route', after(['waist_yaw_link']), 0.75], ['torso/09', 'plug:b', 0, 1]] }] });
add({ id: 'head-power', bus: 'power', name: 'Head power cable', ends: ['headXt30', 'headPower'], leads: [{ mm: 1000, source: take('RPU', 'Head Board', 1000), stages: [[HEAD, 'plug:a', 0, 1], ['torso/03', 'route', after(['waist_yaw_link']), 0.75], ['torso/09', 'plug:b', 0, 1]] }] });
add({ id: 'speaker', bus: 'sound', name: 'Speaker cable', joins: 'WAGO', ends: ['headSpeaker', 'speaker'], leads: [
  { mm: 300, source: take('Head Board', 'WAGO', 300), stages: [[HEAD, 'plug:a', 0, 1], ['torso/03', 'route', after(['waist_yaw_link']), 1], ['torso/09', 'join', 0, 1]] },
  { mm: 50, source: take('Speaker', 'WAGO', 50), stages: [['torso/04', 'plug:b', 0, 1], ['torso/09', 'join', 0, 1]] },
] });
add({ id: 'hat', bus: 'data', name: 'Media Hat cable', ends: ['headHat', 'hat'], leads: [{ mm: 200, source: take('Head Board', 'RPI 5 Hat', 200), stages: [[HEAD, 'plug:ab', 0, 1], ['torso/08', 'with', 0, 1]] }] });
add({ id: 'usb-c', bus: 'data', name: 'USB-C to USB-A cable', ends: ['headUsbC', 'piUsb'], leads: [{ mm: 100, source: take('Head Board', 'RPI', 100), stages: [[HEAD, 'plug:ab', 0, 1], ['torso/08', 'with', 0, 1]] }] });
add({ id: 'fan', bus: 'power', name: 'RPU fan cable', ends: ['fan', 'fanLead'], leads: [{ mm: 100, source: take('RPU', 'Fan', 100), stages: [[RPU, 'plug:a', 0, 1], ['torso/07', 'with', 0, 1]] }] });
// In the guide's steps, but in neither list: no length is given.
add({ id: 'camera', bus: 'data', name: 'Camera cable', ends: ['camera', 'piUsbCamera'], leads: [{ mm: null, source: null, stages: [[HEAD, 'plug:ab', 0, 1], ['torso/08', 'with', 0, 1]] }] });
add({ id: 'battery', bus: 'power', name: 'Battery lead', ends: ['batteryLead', 'battery'], leads: [{ mm: null, source: null, stages: [['torso/10', 'plug:b', 0, 1]] }] });
if (rows.some((r) => !r.used)) throw new Error('not every listed cable has a route');

// ---------- routes ----------
const t0 = Date.now();
// The harmonic actuators have a hollow shaft (H17, H14: 17 and 14 mm); the CAD closes its ends.
const shafts = actuators.filter((a) => a.shaft).map((a) => {
  const [back, front] = a.shaft, d = front.clone().sub(back).normalize().multiplyScalar(0.005);
  return { a: back.clone().sub(d), b: front.clone().add(d), r: Number(a.model.match(/-H(\d+)/)[1]) / 2000 };
});
const space = new CableSpace(solids, shafts);
console.log(`space ${space.n.join(' x ')} cells in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
/** Where a cable leaves its plug: up to 14 mm straight out, as far as there is room. */
const lead = (p) => {
  let t = 0.004;
  for (let d = 0.004; d <= 0.014; d += 0.001) { if (space.solid[space.cell(p.at.clone().addScaledVector(p.out, d))] && d > 0.006) break; t = d; }
  return p.at.clone().addScaledVector(p.out, t);
};
const mouth = (a, k, d) => { const [back, front] = a.shaft, out = (k ? front.clone().sub(back) : back.clone().sub(front)).normalize(); return a.shaft[k].clone().addScaledVector(out, d); };
function way(from, to, via) {
  const stops = [lead(from), ...via, lead(to)], points = [from.at.clone()];
  let cost = 0, through = 0;
  for (let k = 1; k < stops.length; k++) {
    const r = space.path(stops[k - 1], stops[k]);
    cost += r.cost;
    for (const q of r.points) if (space.solid[space.cell(q)]) through++;
    points.push(...(k > 1 ? r.points.slice(1) : r.points));
  }
  points.push(to.at.clone());
  return { points, cost, through };
}
const socket = (e, k) => (typeof e === 'string' ? PORTS[e] : actuator(e[0]).ports[k]);
// Two cables of one actuator cannot share a socket: try both ways round and keep the shorter total.
const chains = [['left-leg'], ['right-leg'], ['left-arm'], ['right-arm'], ['waist-neck']].map(([bus]) => cables.filter((c) => c.bus === bus));
const choices = (c, end) => { const e = c.ends[end]; return typeof e === 'string' ? [0] : e[1] === null ? [0, 1] : [e[1]]; };
const memo = new Map();
const routed = (c, i, j) => {
  const key = `${c.id}:${i}:${j}`;
  if (!memo.has(key)) {
    // Spliced leads of the hollow actuators run back through the shaft.
    const via = [];
    c.ends.forEach((e, end) => {
      if (!Array.isArray(e) || e[1] !== 0 || !actuator(e[0]).shaft || !c.joins) return;
      const v = [mouth(actuator(e[0]), 0, 0.012), mouth(actuator(e[0]), 0, -0.01), mouth(actuator(e[0]), 1, -0.004)];
      if (end === 0) via.push(...v); else via.push(...v.reverse());
    });
    memo.set(key, way(socket(c.ends[0], i), socket(c.ends[1], j), via));
  }
  return memo.get(key);
};
for (const chain of [...chains, ...cables.filter((c) => !chains.flat().includes(c)).map((c) => [c])]) {
  // Every free actuator gets a bit; its two cables take opposite sockets.
  const free = [...new Set(chain.flatMap((c) => c.ends.filter((e) => Array.isArray(e) && e[1] === null).map((e) => e[0])))];
  let best = null;
  for (let bits = 0; bits < 1 << free.length; bits++) {
    const seen = new Set();
    const pick = chain.map((c) => c.ends.map((e) => {
      if (!Array.isArray(e)) return 0;
      if (e[1] !== null) return e[1];
      const b = (bits >> free.indexOf(e[0])) & 1, k = seen.has(e[0]) ? 1 - b : b;
      seen.add(e[0]);
      return k;
    }));
    const cost = chain.reduce((s, c, k) => s + routed(c, ...pick[k]).cost, 0);
    if (!best || cost < best.cost) best = { cost, pick };
  }
  chain.forEach((c, k) => { c.sockets = best.pick[k]; c.way = routed(c, ...best.pick[k]); });
}
console.log(`${memo.size} ways in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
// ---------- let them settle ----------
const known = new Set([...lessons.flatMap((l) => l.steps.map((x) => x.id)), HEAD, RPU]);
const mm = (v) => v.toArray().map((x) => Math.round(x * 10000) / 10);
const round = (x) => Math.round(x * 1000) / 1000;
const out = [];
for (const c of cables) {
  const listed = c.leads.every((l) => l.mm) ? c.leads.reduce((s, l) => s + l.mm, 0) / 1000 : null;
  const taut = lengthOf(settle(space, c.way.points, lengthOf(c.way.points) * 0.9));
  // Some of the spare length shows as slack; the rest is for the builder to tuck away.
  const path = settle(space, c.way.points, listed ? Math.min(listed, taut + Math.min(0.03, Math.max(0, listed - taut) * 0.4)) : taut + 0.01);
  const drawn = lengthOf(path), through = path.slice(2, -2).filter((q) => space.solid[space.cell(q)]).length;
  if (listed && drawn > listed) throw new Error(`${c.id}: drawn longer (${Math.round(drawn * 1000)} mm) than it is (${listed * 1000} mm)`);
  // A joined pair is drawn as two leads, split in proportion to their lengths.
  let done = 0;
  const leads = c.leads.map((l) => {
    const share = c.leads.length === 1 ? 1 : l.mm / 1000 / listed, points = slice(path, done, done + share);
    done += share;
    const stages = l.stages.map(([step, act, a, b]) => {
      if (!known.has(step)) throw new Error(`${c.id}: no step ${step}`);
      const at = (x) => (typeof x === 'function' ? x({ points }) : x);
      return { step, do: act, from: round(Math.max(0, at(a))), to: round(Math.min(1, at(b))) };
    });
    return { mm: l.mm, source: l.source && `${l.source.file.split('/').pop()}:${l.source.row}`, stages, path: simplify(points, 0.0007).flatMap(mm) };
  });
  const end = (e, k) => {
    const p = socket(e, c.sockets[k]);
    return { ...(typeof e === 'string' ? { board: p.board, port: p.name } : { actuator: e[0] }), at: mm(p.at), out: p.out.toArray().map(round), wide: p.wide.toArray().map(round) };
  };
  out.push({ id: c.id, bus: c.bus, name: c.name, joins: c.joins, ends: c.ends.map(end), drawn: Math.round(drawn * 1000), leads });
  console.log(c.id.padEnd(12), listed ? `${Math.round(listed * 1000)} mm`.padStart(8) : '       -', `drawn ${Math.round(drawn * 1000)}`.padStart(11), through ? `${through} points inside a part` : '', leads.map((l) => l.stages.map((s) => `${s.step} ${s.do} ${s.from}-${s.to}`).join(', ')).join(' | '));
}
/** The part of a polyline between two shares of its length. */
function slice(points, a, b) {
  const total = lengthOf(points), from = a * total, to = b * total, got = [];
  let s = 0;
  points.forEach((p, i) => {
    const len = i ? p.distanceTo(points[i - 1]) : 0, before = s;
    s += len;
    if (i && before < from && s > from + 1e-9) got.push(points[i - 1].clone().lerp(p, (from - before) / len));
    if (s >= from - 1e-9 && s <= to + 1e-9) got.push(p.clone());
    if (i && before < to - 1e-9 && s > to + 1e-9) got.push(points[i - 1].clone().lerp(p, (to - before) / len));
  });
  return got;
}
writeFileSync('src/data/wiring.json', JSON.stringify({
  source: {
    lists: LISTS, board: BOARD, repository: pins.repository, commit: pins.commit, licence: 'CERN-OHL-S-2.0',
    guide: 'https://docs.asimov.inc/asimov/1/build/assembly-preparations/part-organisation/cables',
  },
  note: 'Ends, lengths and connectors from the lists; the steps from the assembly guide. Paths are drawn by tools/build-wiring.mjs, not documented: pelvis frame, mm, standing pose.',
  actuators: actuators.map((a) => ({ id: a.id, name: a.name, part: a.part, model: a.model })),
  cables: out,
}) + '\n');
console.log(`${out.length} cables, ${out.reduce((n, c) => n + c.leads.length, 0)} leads`);
