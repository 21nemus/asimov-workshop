// Christmas tree: tiers of fir over the body, twigs along the arms, a trunk for legs, gift boxes
// for shoes, baubles, a bead garland and lights that twinkle one by one.
import { BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, Points, Quaternion, SphereGeometry, Vector3, type Object3D } from 'three';
import { Costume, SIDES } from './costume.ts';
import { bauble, bulbMaterial, clothBump, firMaterial, gold, haloMaterial, leather, velvet } from './fabrics.ts';
import { frame, normalAt, pointAt, shapeTube, type Fit } from './fit.ts';
import { Sewing, seeded, type Rand } from './sewing.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const LIGHTS = ['#ffd27a', '#ff4a3a', '#4dd07a', '#5aa2ff', '#ffb02e', '#ff6fae'];
const BAUBLES = ['#b3121d', '#e0a63c', '#c9ccd2', '#1c5fa8', '#b3121d', '#e0a63c'];

/** A twig: two crossed blades, stem along +y from the origin, one unit long. */
function twigGeometry(): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [x, z] of [[1, 0], [0.25, 0.97]]) {
    const b = pos.length / 3, w = 0.2;
    // Blades arch a little: three rows each.
    for (const [v, lift] of [[0, 0], [0.5, 0.05], [1, -0.03]]) for (const s of [-1, 1]) {
      pos.push(s * w * x + lift * z, v, s * w * z + lift * x);
      nor.push(0, 0.35, 0.94);
      uv.push((s + 1) / 2, v);
    }
    for (const o of [0, 2]) idx.push(b + o, b + o + 1, b + o + 2, b + o + 1, b + o + 3, b + o + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

interface Twig { p: Vector3; dir: Vector3; out: Vector3; len: number }
interface Lamp { p: Vector3; color: Color }

export function* dressTree(c: Costume): Generator<void> {
  const rand = seeded(1225);
  const bump = clothBump();
  const under = velvet('#0f3320', '#2f6a44', bump);
  const bark = velvet('#4a3322', '#8a6a4a', bump);
  const fir = firMaterial();
  const twigGeo = twigGeometry();
  const bulbGeo = new SphereGeometry(1, 10, 8), ballGeo = new SphereGeometry(1, 20, 14);
  const bulbs = bulbMaterial(c.clock), halos = haloMaterial(c.clock, 0.075), glass = bauble(), brass = gold();

  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), basisX = new Vector3();
  const plant = (parent: Object3D, twigs: Twig[], lit: Lamp[], offset?: Vector3) => {
    const geo = twigGeo.clone();
    const mesh = new InstancedMesh(geo, fir, twigs.length);
    const col = new Color(), glow = new Float32Array(3 * twigs.length), tip = new Vector3();
    twigs.forEach((t, i) => {
      tip.copy(t.p).addScaledVector(t.dir, (0.6 * t.len) / t.dir.length());
      for (const l of lit) {
        const k = 0.55 / (1 + (tip.distanceToSquared(l.p) / 0.022 ** 2) ** 1.5);
        glow[3 * i] += l.color.r * k; glow[3 * i + 1] += l.color.g * k; glow[3 * i + 2] += l.color.b * k;
      }
    });
    geo.setAttribute('glow', new InstancedBufferAttribute(glow, 3));
    twigs.forEach((t, i) => {
      const y = t.dir.clone().normalize();
      const z = t.out.clone().addScaledVector(y, -t.out.dot(y));
      if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(y, -y.z);
      z.normalize();
      basisX.crossVectors(y, z);
      const roll = (rand() - 0.5) * 0.9;
      m.makeBasis(basisX, y, z);
      q.setFromRotationMatrix(m).multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), roll));
      m.compose(offset ? t.p.clone().sub(offset) : t.p, q, s.setScalar(t.len));
      mesh.setMatrixAt(i, m);
      // A few frosted tips among the green.
      const frost = rand() < 0.12 ? 0.55 + rand() * 0.3 : 0;
      col.setRGB(0.95 + rand() * 0.45, 1.05 + rand() * 0.5, 0.95 + rand() * 0.3).lerp(new Color(3.2, 3.4, 3.5), frost * 0.5);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
  };
  const lights = (parent: Object3D, at: Vector3[], offset?: Vector3): Lamp[] => {
    const lamps: Lamp[] = [];
    const n = at.length;
    const mesh = new InstancedMesh(bulbGeo, bulbs, n);
    const phase = new Float32Array(n), pos = new Float32Array(3 * n), cols = new Float32Array(3 * n);
    const col = new Color();
    at.forEach((p0, i) => {
      const p = offset ? p0.clone().sub(offset) : p0;
      mesh.setMatrixAt(i, m.compose(p, q.identity(), s.set(0.0062, 0.0062, 0.0078)));
      col.set(LIGHTS[Math.floor(rand() * LIGHTS.length)]);
      mesh.setColorAt(i, col);
      phase[i] = rand();
      lamps.push({ p: p0, color: col.clone() });
      p.toArray(pos, 3 * i);
      col.toArray(cols, 3 * i);
    });
    const geo = bulbGeo.clone();
    geo.setAttribute('phase', new InstancedBufferAttribute(phase, 1));
    mesh.geometry = geo;
    mesh.frustumCulled = false;
    const pts = new BufferGeometry();
    pts.setAttribute('position', new Float32BufferAttribute(pos, 3));
    pts.setAttribute('color', new Float32BufferAttribute(cols, 3));
    pts.setAttribute('phase', new Float32BufferAttribute(phase, 1));
    const glow = new Points(pts, halos);
    glow.frustumCulled = false;
    glow.renderOrder = 20;
    parent.add(mesh, glow);
    return lamps;
  };
  const balls = (parent: Object3D, at: Vector3[], r: number, offset?: Vector3) => {
    const mesh = new InstancedMesh(ballGeo, glass, at.length);
    const col = new Color();
    at.forEach((p, i) => {
      const k = r * (0.8 + rand() * 0.45);
      mesh.setMatrixAt(i, m.compose(offset ? p.clone().sub(offset) : p, q.identity(), s.setScalar(k)));
      mesh.setColorAt(i, col.set(BAUBLES[Math.floor(rand() * BAUBLES.length)]));
    });
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
  };
  /** Twigs over a surface, pointing outwards and along `down` (the garment's axis, signed). */
  const cover = (fit: Fit, rows: number, spacing: number, len: number, down: number, rnd: Rand, from = 0, to = 1): Twig[] => {
    const out: Twig[] = [];
    const t0 = fit.t[0], t1 = fit.t[fit.t.length - 1];
    for (let i = 0; i < rows; i++) {
      const k = from + (to - from) * (rows === 1 ? 0.5 : i / (rows - 1)), t = t0 + (t1 - t0) * k;
      let around = 0;
      for (let j = 0; j < 24; j++) around += pointAt(fit, t, (j / 24) * 2 * Math.PI).distanceTo(pointAt(fit, t, ((j + 1) / 24) * 2 * Math.PI));
      const n = Math.max(5, Math.round(around / spacing));
      for (let j = 0; j < n; j++) {
        const th = ((j + (i % 2) * 0.5 + (rnd() - 0.5) * 0.7) / n) * 2 * Math.PI;
        const nrm = normalAt(fit, t, th);
        const dir = nrm.clone().multiplyScalar(0.55 + rnd() * 0.35).addScaledVector(fit.frame.u, down * (0.75 + rnd() * 0.35));
        dir.x += (rnd() - 0.5) * 0.3; dir.y += (rnd() - 0.5) * 0.3;
        out.push({ p: pointAt(fit, t + (rnd() - 0.5) * 0.008, th, -0.006), dir, out: nrm, len: len * (0.8 + rnd() * 0.4) });
      }
    }
    return out;
  };
  /** Evenly spaced points on a rising spiral around a garment. */
  const spiral = (fit: Fit, turns: number, n: number, lift: number, start = 0, from = 0.06, to = 0.96): Vector3[] => {
    const t0 = fit.t[0], t1 = fit.t[fit.t.length - 1];
    return Array.from({ length: n }, (_, i) => {
      const k = i / (n - 1);
      return pointAt(fit, t0 + (t1 - t0) * (from + (to - from) * k), start + k * turns * 2 * Math.PI, lift);
    });
  };

  const torso = 'waist_yaw_link';
  const upright = frame([-0.006, 0, 0]);
  // ---------- body: fitted under the arms, so they swing free ----------
  const body = c.fit(torso, upright, { from: -0.004, to: 0.33, ease: 0.008, smooth: 5 });
  {
    const g = c.group(torso);
    const w = new Sewing();
    w.cloth(body);
    c.mesh(g, w.build(), under, { cover: true });
    // Longer twigs front and back, short ones at the sides where the arms pass.
    const twigs = cover(body, 12, 0.026, 0.075, -1, rand).map((t) => {
      const sideways = Math.abs(t.out.y);
      return { ...t, len: t.len * (1 - 0.5 * sideways), dir: t.dir.clone().addScaledVector(V(0, 0, -1), sideways * 0.8) };
    });
    const front = (p: Vector3) => Math.abs(p.y) < 0.088;
    plant(g, twigs, lights(g, spiral(body, 4.2, 96, 0.03, 0.4).filter(front)));
    balls(g, [[0.045, 0.1], [0.075, -0.62], [0.12, 0.58], [0.155, -0.2], [0.205, 0.32], [0.225, -0.58]].flatMap(([t, th]) => [pointAt(body, t, th, 0.03), pointAt(body, t + 0.02, th + Math.PI, 0.03)]), 0.0175);
  }
  yield;
  // ---------- a short tier over the shoulders, like the top of a tree ----------
  {
    const g = c.group(torso);
    const cape = shapeTube(upright, [{ t: 0.318, front: 0.122, back: 0.128, side: 0.178 }, { t: 0.384, front: 0.062, back: 0.074, side: 0.068 }], { rows: 8, angles: 60, power: 2.3 });
    const w = new Sewing();
    w.cloth(cape);
    c.mesh(g, w.build(), under, { cover: true });
    plant(g, cover(cape, 5, 0.022, 0.07, -1, rand, 0, 0.94), lights(g, spiral(cape, 1.6, 34, 0.03, 0.9)));
    balls(g, Array.from({ length: 7 }, (_, i) => pointAt(cape, 0.322 + (i % 2) * 0.026, ((i + 0.25) / 7) * 2 * Math.PI, 0.03)), 0.017);
  }
  yield;
  // ---------- skirts of fir from the waist to above the knees ----------
  const tiers: { fit: Fit; pivot: Vector3; twig: number; rows: number; limit: number }[] = [
    { fit: shapeTube(upright, [{ t: -0.175, front: 0.212, back: 0.205, side: 0.235 }, { t: -0.052, front: 0.085, back: 0.112, side: 0.105 }], { rows: 12, angles: 60, power: 2.1 }), pivot: V(-0.006, 0, -0.02), twig: 0.088, rows: 6, limit: 0.07 },
    { fit: shapeTube(upright, [{ t: -0.32, front: 0.275, back: 0.262, side: 0.298 }, { t: -0.15, front: 0.15, back: 0.15, side: 0.17 }], { rows: 14, angles: 60, power: 2.05 }), pivot: V(-0.006, 0, -0.02), twig: 0.1, rows: 7, limit: 0.095 },
  ];
  tiers.forEach((tier, k) => {
    const l = c.hang(torso, tier.pivot, { stiffness: 80 - 16 * k, damping: 8, limit: tier.limit });
    const w = new Sewing();
    w.cloth(tier.fit, { fold: (t, th) => 0.006 * Math.sin(th * 13 + k) * (1 - (t - tier.fit.t[0]) / 0.17) });
    c.mesh(l.group, w.build(), under, { offset: tier.pivot, cover: true });
    plant(l.group, cover(tier.fit, tier.rows, 0.024, tier.twig, -1, rand, 0, 0.97), lights(l.group, spiral(tier.fit, 2, 46 + 16 * k, 0.034, k * 1.7), tier.pivot), tier.pivot);
    const beads = new Sewing();
    const n = 150;
    for (let i = 0; i < n; i++) {
      const th = (i / n) * 2 * Math.PI, sag = 0.02 * Math.abs(Math.sin(th * 4));
      beads.ball(pointAt(tier.fit, tier.fit.t[0] + 0.075 - sag, th, 0.036), 0.0046, undefined, undefined, { rows: 5, cols: 7 });
    }
    c.mesh(l.group, beads.build(), brass, { offset: tier.pivot });
    const around = 9 + 2 * k;
    balls(l.group, Array.from({ length: around }, (_, i) => pointAt(tier.fit, tier.fit.t[0] + 0.022 + (i % 2) * 0.05, ((i + 0.3) / around) * 2 * Math.PI, 0.036)), 0.021, tier.pivot);
  });

  for (const side of SIDES) {
    const sg = side === 'left' ? 1 : -1;
    yield;
    // ---------- arms: branches ----------
    const branch = (name: string, fit: Fit, rows: number, len: number, down: number, bulbsN: number, opts: Parameters<Sewing['cloth']>[1] = {}, inner = true) => {
      const g = c.group(name);
      const w = new Sewing();
      w.cloth(fit, opts);
      c.mesh(g, w.build(), under, { cover: true });
      // Nothing long on the side facing the body.
      const twigs = cover(fit, rows, 0.024, len, down, rand).map((t) => (inner && t.out.y * sg < -0.35 ? { ...t, len: t.len * 0.45 } : t));
      plant(g, twigs, bulbsN ? lights(g, spiral(fit, 2.2, bulbsN, 0.026, sg * 0.5).filter((p) => (p.y - fit.frame.origin.y) * sg > -0.03)) : []);
    };
    branch(`${side}_shoulder_pitch_link`, c.fit(`${side}_shoulder_pitch_link`, frame([0, 0, 0], [0, sg, 0], [1, 0, 0]), { from: 0.012, to: 0.092, ease: 0.006 }), 3, 0.05, 1, 0, { end: 'cap' }, false);
    branch(`${side}_shoulder_roll_link`, c.fit(`${side}_shoulder_roll_link`, frame([0, 0, 0]), { from: -0.118, to: 0.05, ease: 0.007, smooth: 5 }), 7, 0.066, -1, 20, { end: 'cap' });
    branch(`${side}_shoulder_yaw_link`, c.fit(`${side}_shoulder_yaw_link`, frame([0, 0, 0]), { from: -0.134, to: 0.014, ease: 0.007, smooth: 5 }), 6, 0.058, -1, 16, { start: 'cap' });
    const forearm = c.fit(`${side}_elbow_link`, frame([0, 0, 0], [0.766044, 0, -0.642788], [0.642788, 0, 0.766044]), { from: -0.05, to: 0.106, ease: 0.007, smooth: 5 });
    branch(`${side}_elbow_link`, forearm, 7, 0.056, 1, 16, { start: 'cap' });

    yield;
    // ---------- legs: a trunk in two parts ----------
    const trunk = (name: string, fit: Fit, opts: Parameters<Sewing['cloth']>[1]) => {
      const w = new Sewing();
      const ridge = (t: number, th: number) => 0.0028 * (1 + Math.sin(th * 13 + Math.sin(t * 38 + th * 2) * 1.6));
      w.cloth(fit, { ...opts, fold: ridge });
      c.mesh(c.group(name), w.build(), bark, { cover: true });
    };
    trunk(`${side}_hip_yaw_link`, c.fit(`${side}_hip_yaw_link`, frame([0, 0, 0]), { from: -0.226, to: 0.074, ease: 0.006, smooth: 6, angles: 72 }), { start: 'cap', end: 'cap' });
    trunk(`${side}_knee_link`, c.fit(`${side}_knee_link`, frame([-0.002, 0, 0]), { from: -0.25, to: 0.08, ease: 0.006, smooth: 6, angles: 72 }), { end: 'cap' });

    yield;
    // ---------- feet: gift boxes, soles at the robot's own foot height ----------
    const g = c.group(`${side}_ankle_roll_link`);
    const box = new Sewing(), ribbon = new Sewing();
    const lo: [number, number, number] = [-0.062, -0.05, -0.0335], hi: [number, number, number] = [0.154, 0.05, 0.034];
    box.box(lo, hi);
    box.box([lo[0] - 0.004, lo[1] - 0.004, 0.018], [hi[0] + 0.004, hi[1] + 0.004, 0.041]);
    ribbon.box([0.092, lo[1] - 0.0052, lo[2] + 0.0004], [0.11, hi[1] + 0.0052, 0.0424]);
    ribbon.box([lo[0] - 0.0052, -0.009, lo[2] + 0.0004], [hi[0] + 0.0052, 0.009, 0.0424]);
    for (const b of [1, -1]) {
      const loop = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return V(0.101 + 0.008 * Math.sin(a * 2) * b, b * (0.019 - 0.019 * Math.cos(a)), 0.05 + 0.011 * Math.sin(a)); });
      ribbon.rope(loop, () => 0.0036, { closed: true, sides: 6 });
    }
    ribbon.ball(V(0.101, 0, 0.049), 0.0075);
    c.mesh(g, box.build(), leather(side === 'left' ? '#9c1420' : '#1c5fa8'), { cover: true });
    c.mesh(g, ribbon.build(), brass);
  }

  yield;
  // ---------- head: the tree's top, with the face looking out below it ----------
  {
    const head = 'neck_pitch_link';
    const g = c.group(head);
    const f = frame([0.012, 0, 0]);
    const cone = shapeTube(f, [{ t: 0.082, front: 0.104, back: 0.103, side: 0.086 }, { t: 0.146, front: 0.064, back: 0.064, side: 0.056 }, { t: 0.225, front: 0.012, back: 0.012, side: 0.012 }], { rows: 16, angles: 40, power: 2.2 });
    const w = new Sewing();
    w.cloth(cone, { end: 'cap' });
    c.mesh(g, w.build(), under, { cover: true });
    const lit = lights(g, spiral(cone, 3.2, 38, 0.024, 0.9, 0.06, 0.86));
    // Short twigs over the visor so the face stays in view.
    plant(g, cover(cone, 8, 0.024, 0.062, -1, rand).map((t) => {
      const face = Math.max(0, t.out.x) * Math.max(0, (0.13 - t.p.z) / 0.05);
      return { ...t, len: t.len * (1 - 0.5 * Math.min(1, face)), dir: t.dir.clone().addScaledVector(t.out, face * 0.9) };
    }), lit);
    balls(g, Array.from({ length: 7 }, (_, i) => pointAt(cone, 0.098 + (i % 2) * 0.034, ((i + 0.5) / 7) * 2 * Math.PI, 0.026)), 0.0135);
    // Star: five points, two-sided, with a raised centre.
    const star = new Sewing();
    const centre = V(0.012, 0, 0.268), R = 0.044, r = 0.018, D = 0.012;
    const rim = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r : R; return V(centre.x, centre.y + Math.cos(a) * k, centre.z + Math.sin(a) * k); });
    for (let i = 0; i < 10; i++) {
      const p = rim[i], n = rim[(i + 1) % 10];
      const fr = V(centre.x + D, centre.y, centre.z), bk = V(centre.x - D, centre.y, centre.z);
      star.grid([[p, n], [fr, fr]], false);
      star.grid([[n, p], [bk, bk]], false);
    }
    const sm = gold();
    sm.emissive = new Color('#ffb43a');
    sm.emissiveIntensity = 0.9;
    c.mesh(g, star.build(), sm);
    const stem = new Sewing();
    stem.rope([V(0.012, 0, 0.215), V(0.012, 0, 0.255)], () => 0.004, { sides: 8 });
    c.mesh(g, stem.build(), brass);
  }
}
