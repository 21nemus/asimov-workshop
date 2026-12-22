// Snowman: packed snow in three big balls and a stack of smaller ones for legs, branches for arms,
// knitted mittens and scarf, a top hat, a carrot, and coal. The camera looks out of the smile.
import { Vector3 } from 'three';
import { Costume, SIDES } from './costume.ts';
import { clothBump, coal, felt, knit, plastic, snow, velvet } from './fabrics.ts';
import { frame, normalAt, pointAt, radiusAt, shapeTube, type Fit } from './fit.ts';
import { Sewing, seeded } from './sewing.ts';
import { armFits, handPoint, legFits, mitten, ribbon, swell } from './suit.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function* dressSnowman(c: Costume): Generator<void> {
  const rand = seeded(1812);
  const bump = clothBump();
  const white = snow(), black = coal();
  const bark = velvet('#5a3f28', '#9a7a55', bump);
  const wool = knit(['#b3202a', '#b3202a', '#b3202a', '#f1ece0']);
  const red = knit(['#b3202a', '#a81c27']);
  const hatFelt = felt('#1b1c21', bump), band = felt('#b3202a', bump);
  const leaf = felt('#1f6a3a', bump), berry = plastic('#d0202c'), carrot = felt('#ef7a1e', bump);
  const torso = 'waist_yaw_link', head = 'neck_pitch_link';
  const upright = frame([-0.006, 0, 0]);

  /** Hand-packed lumps: no two sides alike, never deeper than the ease of the cloth beneath. */
  const lumps = (deep: number, n: number, seed: number) => (t: number, th: number) =>
    deep * (1.5 + Math.sin(t * n + Math.sin(th * 2 + seed) * 1.4) * 0.6 + Math.sin(th * 3 + seed + t * n * 0.45) * 0.55 + Math.sin(th * 5 - t * n * 0.8 + seed * 2) * 0.35);
  /** Ball profile: radius at height t for a ball at `mid`, `tall` half as high. */
  const ball = (mid: number, tall: number, front: number, back: number, side: number) => (t: number, th: number) => {
    const h = 1 - ((t - mid) / tall) ** 2;
    if (h <= 0) return 0;
    const co = Math.cos(th), a = co > 0 ? front : back;
    return Math.sqrt(h) / Math.hypot(co / a, Math.sin(th) / side);
  };
  /** A few irregular lumps of coal. */
  const lump = (w: Sewing, p: Vector3, r: number) => {
    const a = rand() * 6, b = rand() * 6;
    w.ball(p, r, r * (0.9 + rand() * 0.2), r * (0.86 + rand() * 0.2), { rows: 7, cols: 9, bump: (d) => 0.13 * Math.sin(d.x * 5 + a) + 0.13 * Math.sin(d.y * 6 + d.z * 4 + b) });
  };

  // ---------- body: two big balls ----------
  const chest = swell(c.fit(torso, upright, { from: -0.022, to: 0.338, step: 0.0075, ease: 0.009, smooth: 6, angles: 72 }), ball(0.155, 0.186, 0.166, 0.17, 0.153));
  const low = ball(-0.094, 0.132, 0.186, 0.194, 0.204);
  const base = c.shell('pelvis_link', torso, shapeTube(upright, Array.from({ length: 19 }, (_, i) => {
    const t = 0.022 - 0.232 * (i / 18);
    return { t, front: Math.max(0.03, low(t, 0)), back: Math.max(0.03, low(t, Math.PI)), side: Math.max(0.03, low(t, Math.PI / 2)) };
  }), { rows: 34, angles: 80, power: 2.1 }), -0.17, -0.02);
  {
    const g = c.group(torso), w = new Sewing();
    w.cloth(chest, { start: 'cap', fold: lumps(0.0026, 26, 1) });
    w.cloth(base, { start: 'cap', end: 'cap', fold: lumps(0.0032, 24, 4) });
    c.mesh(g, w.build(), white, { cover: true });
    const buttons = new Sewing();
    for (const t of [0.255, 0.18, 0.1]) lump(buttons, pointAt(chest, t, 0, 0.007), 0.0145);
    lump(buttons, pointAt(base, -0.07, 0, 0.008), 0.0145);
    c.mesh(g, buttons.build(), black);
  }

  yield;
  // ---------- scarf ----------
  {
    const g = c.group(torso), wrap = new Sewing();
    // Two turns of a thick knit, the upper one tighter.
    for (const [z, x, y, r, twist] of [[0.334, 0.098, 0.112, 0.024, 0.0], [0.362, 0.082, 0.094, 0.021, 1.3]]) {
      const n = 48, rows: Vector3[][] = [];
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n, o = V(Math.cos(a), Math.sin(a), 0);
        const p = V(-0.012 + Math.cos(a) * x, Math.sin(a) * y, z + 0.006 * Math.sin(a * 2 + twist) - 0.012 * Math.max(0, Math.cos(a)));
        const fat = r * (1 + 0.07 * Math.sin(a * 5 + twist));
        rows.push(Array.from({ length: 16 }, (_, j) => { const b = (2 * Math.PI * j) / 16; return p.clone().addScaledVector(o, Math.cos(b) * fat * 0.82).add(V(0, 0, -Math.sin(b) * fat)); }));
      }
      wrap.grid(rows);
    }
    c.mesh(g, wrap.build(), wool, { cover: true });
    // Knot and two loose ends, one down the front and one over the shoulder.
    const pivot = pointAt(chest, 0.32, 0.62, 0.02), l = c.hang(torso, pivot, { stiffness: 55, damping: 5, limit: 0.1 });
    const ends = new Sewing(), fringe = new Sewing();
    ends.ball(pivot, 0.024, 0.026, 0.024, { rows: 12, cols: 18 });
    for (const [th0, th1, len, lift] of [[0.6, 0.5, 0.215, 0.012], [0.72, 0.84, 0.15, 0.019]]) {
      const path: Vector3[] = [], out: Vector3[] = [], n = 20;
      for (let i = 0; i <= n; i++) {
        const k = i / n, t = 0.322 - len * k, th = th0 + (th1 - th0) * k;
        path.push(pointAt(chest, t, th, lift + 0.004 * Math.sin(k * 7)));
        out.push(normalAt(chest, Math.max(0.02, t), th));
      }
      ribbon(ends, path, out, 0.0265, 0.008);
      const p = path[n], o = out[n], side = V(0, 0, 1).cross(o).normalize();
      for (let i = 0; i < 9; i++) {
        const q = p.clone().addScaledVector(side, ((i - 4) / 4) * 0.024).addScaledVector(o, 0.003), sw = (rand() - 0.5) * 0.008;
        fringe.rope([q, q.clone().add(V(0, 0, -0.012)).addScaledVector(side, sw * 0.5), q.clone().add(V(0, 0, -0.027)).addScaledVector(side, sw)], (k) => 0.0021 * (1 - 0.4 * k), { sides: 6 });
      }
    }
    c.mesh(l.group, ends.build(), wool, { offset: pivot });
    c.mesh(l.group, fringe.build(), velvet('#f1ece0', '#ffffff', bump), { offset: pivot });
  }

  yield;
  // ---------- arms and legs ----------
  for (const side of SIDES) {
    const s = side === 'left' ? 1 : -1;
    const ridge = (t: number, th: number) => 0.0026 * (1 + Math.sin(th * 11 + Math.sin(t * 40 + th * 2) * 1.6));
    const put = (name: string, mat: Parameters<Costume['mesh']>[2], ...pieces: [Fit, Parameters<Sewing['cloth']>[1]?][]) => {
      const w = new Sewing();
      for (const [f, o] of pieces) w.cloth(f, o);
      return c.mesh(c.group(`${side}_${name}`), w.build(), mat, { cover: true });
    };
    const arm = yield* armFits(c, side), leg = yield* legFits(c, side);
    put('shoulder_pitch_link', bark, [arm.shoulder, { end: 'cap', fold: ridge }]);
    put('shoulder_roll_link', bark, [arm.upper, { end: 'cap', fold: ridge }]);
    put('shoulder_yaw_link', bark, [arm.lower, { start: 'cap', fold: ridge }]);
    put('elbow_link', bark, [arm.forearm, { start: 'cap', fold: ridge }]);
    // Side shoots, as on any branch picked up from the ground.
    const shoot = (body: string, p: Vector3, dir: Vector3, len: number, r: number) => {
      const w = new Sewing(), d = dir.clone().normalize(), bend = V(0, 0, 1).addScaledVector(d, -d.z);
      const at = (k: number) => p.clone().addScaledVector(d, len * k).addScaledVector(bend, len * 0.32 * k * k);
      w.rope(Array.from({ length: 9 }, (_, i) => at(i / 8)), (k) => r * (1 - 0.72 * k), { sides: 8 });
      const fork = d.clone().addScaledVector(bend, -0.75).add(V(0.35, 0, 0)).normalize(), f0 = at(0.5);
      w.rope([f0, f0.clone().addScaledVector(fork, len * 0.22), f0.clone().addScaledVector(fork, len * 0.42).add(V(0, 0, len * 0.08))], (k) => r * 0.55 * (1 - 0.6 * k), { sides: 7 });
      c.mesh(c.group(`${side}_${body}`), w.build(), bark);
    };
    shoot('shoulder_roll_link', V(-0.01, s * 0.032, -0.06), V(-0.35, s, 0.35), 0.105, 0.0085);
    shoot('elbow_link', V(0.004, s * 0.03, -0.012), V(0.1, s, 0.1), 0.08, 0.007);
    // Mitten with a rolled cuff.
    const wrist = c.group(`${side}_wrist_yaw_link`);
    c.mesh(wrist, mitten(side, 1.06).build(), red, { cover: true });
    const cuff = new Sewing();
    const loop = Array.from({ length: 30 }, (_, j) => { const a = (2 * Math.PI * j) / 30; return handPoint(-0.012, Math.cos(a) * 0.035, Math.sin(a) * 0.028); });
    cuff.rope(loop, () => 0.0125, { closed: true, sides: 12 });
    c.mesh(wrist, cuff.build(), wool, { cover: true });

    // Legs: a ball on the thigh, one on the shin, and a flattened one for the foot.
    put('hip_pitch_link', white, [leg.hip, { end: 'cap' }]);
    put('hip_yaw_link', white, [swell(leg.thigh, ball(-0.105, 0.14, 0.084, 0.076, 0.07)), { start: 'cap', end: 'cap', fold: lumps(0.002, 40, 2 + s) }]);
    put('knee_link', white, [swell(leg.shin, ball(-0.125, 0.15, 0.082, 0.084, 0.078)), { end: 'cap', from: -0.25, fold: lumps(0.002, 40, 5 + s) }]);
    const foot = new Sewing();
    foot.cloth(leg.foot);
    const mound: Fit = shapeTube(frame([0.03, 0, 0]), [{ t: -0.03, front: 0.128, back: 0.098, side: 0.058 }, { t: -0.012, front: 0.134, back: 0.103, side: 0.064 }, { t: 0.02, front: 0.118, back: 0.1, side: 0.06 }, { t: 0.05, front: 0.076, back: 0.092, side: 0.053 }, { t: 0.07, front: 0.036, back: 0.08, side: 0.046 }], { rows: 16, angles: 44, power: 2.2 });
    foot.cloth(mound, { fold: (t, th) => lumps(0.0014, 60, 3 + s)(t, th) * Math.min(1, (t + 0.03) / 0.02) });
    c.mesh(c.group(`${side}_ankle_roll_link`), foot.build(), white, { cover: true });
  }

  yield;
  // ---------- head ----------
  {
    const g = c.group(head);
    const f = frame([0.012, 0, 0]);
    const ballHead = c.shell(head, head, shapeTube(f, [
      { t: -0.062, front: 0.066, back: 0.066, side: 0.06 }, { t: -0.035, front: 0.094, back: 0.092, side: 0.084 }, { t: 0.0, front: 0.106, back: 0.106, side: 0.097 }, { t: 0.04, front: 0.112, back: 0.112, side: 0.102 },
      { t: 0.085, front: 0.107, back: 0.108, side: 0.098 }, { t: 0.12, front: 0.09, back: 0.091, side: 0.083 }, { t: 0.142, front: 0.056, back: 0.056, side: 0.054 }, { t: 0.15, front: 0.02, back: 0.02, side: 0.02 },
    ], { rows: 62, angles: 132, power: 2.12 }), 0.02, 0.128);
    /** Where a point `y` to the left at height `z` sits on the front of the head. */
    const face = (y: number, z: number, lift = 0) => { let th = 0; for (let i = 0; i < 12; i++) th = Math.asin(Math.max(-0.95, Math.min(0.95, y / (radiusAt(ballHead, z, th) + lift)))); return pointAt(ballHead, z, th, lift); };
    // The camera keeps a clear hole through the snow.
    const EYE = 0.0, HOLE = 0.0148;
    const soft = lumps(0.0013, 46, 7);
    const w = new Sewing();
    w.cloth(ballHead, {
      start: 'cap', end: 'cap', fold: (t, th) => {
        const y = Math.sin(th) * radiusAt(ballHead, t, th), d = Math.cos(th) > 0 ? Math.hypot(y, t - EYE) / HOLE : 9;
        const k = Math.min(1, Math.max(0, (1.25 - d) / 0.5));
        return soft(t, th) * Math.min(1, d / 1.5) - 0.036 * k * k * (3 - 2 * k);
      },
    });
    c.mesh(g, w.build(), white, { cover: true });
    // Coal: two eyes, and a smile whose lowest piece is the camera itself.
    const bits = new Sewing();
    for (const s of [1, -1]) {
      lump(bits, face(s * 0.037, 0.084, 0.004), 0.0135);
      for (const [y, z, r] of [[0.0275, 0.0015, 0.0078], [0.047, 0.0115, 0.0076], [0.0625, 0.026, 0.0072]]) lump(bits, face(s * y, z, 0.003), r);
    }
    c.mesh(g, bits.build(), black);
    // Carrot: rings along it, a little bent.
    const nose = new Sewing(), p0 = face(0, 0.05, -0.012);
    nose.rope(Array.from({ length: 30 }, (_, i) => { const k = i / 29; return p0.clone().add(V(0.118 * k, 0.012 * k * k, 0.004 * k + 0.012 * k * k)); }), (k) => (0.0172 * Math.pow(1 - k, 0.72) + 0.0012) * (1 + 0.035 * Math.sin(k * 74) + 0.03 * Math.sin(k * 31)), { sides: 16 });
    c.mesh(g, nose.build(), carrot);

    // Top hat, worn at a slight angle, with a sprig of holly.
    const seat = V(0.004, 0, 0.128), l = c.hang(head, seat, { stiffness: 140, damping: 9, limit: 0.03 });
    const tilt = V(-0.1, -0.12, 1).normalize(), hf: ReturnType<typeof frame> = frame([seat.x, seat.y, seat.z], [tilt.x, tilt.y, tilt.z]);
    const crown = shapeTube(hf, [{ t: -0.004, front: 0.09, back: 0.094, side: 0.085 }, { t: 0.055, front: 0.082, back: 0.082, side: 0.077 }, { t: 0.125, front: 0.088, back: 0.088, side: 0.083 }], { rows: 14, angles: 48, power: 2 });
    const hat = new Sewing(), wrap = new Sewing(), holly = new Sewing(), berries = new Sewing();
    hat.cloth(crown);
    // The lid, slightly dished, and the brim, rolled up at the sides.
    const disc = (t: number, r0: number, r1: number, n: number, z: (k: number, a: number) => number) => hat.grid(Array.from({ length: n + 1 }, (_, i) => {
      const k = i / n, r = r1 + (r0 - r1) * k;
      return Array.from({ length: 48 }, (_, j) => { const a = (2 * Math.PI * j) / 48; return hf.origin.clone().addScaledVector(hf.u, t + z(1 - k, a)).addScaledVector(hf.a, Math.cos(a) * r).addScaledVector(hf.b, Math.sin(a) * r * 0.945); });
    }));
    disc(0.123, 0.0005, 0.087, 5, (k) => -0.003 * (1 - k * k));
    const roll = (k: number, a: number) => 0.017 * k * k * Math.sin(a) ** 2 - 0.007 * k * Math.cos(a) ** 2;
    disc(0.0, 0.086, 0.136, 8, roll);
    hat.grid(Array.from({ length: 9 }, (_, i) => { const k = i / 8, r = 0.086 + 0.05 * k; return Array.from({ length: 48 }, (_, j) => { const a = (2 * Math.PI * j) / 48; return hf.origin.clone().addScaledVector(hf.u, -0.0055 + roll(k, a)).addScaledVector(hf.a, Math.cos(a) * r).addScaledVector(hf.b, Math.sin(a) * r * 0.945); }); }));
    hat.rope(Array.from({ length: 48 }, (_, j) => { const a = (2 * Math.PI * j) / 48; return hf.origin.clone().addScaledVector(hf.u, -0.0028 + roll(1, a)).addScaledVector(hf.a, Math.cos(a) * 0.136).addScaledVector(hf.b, Math.sin(a) * 0.136 * 0.945); }), () => 0.0034, { closed: true, sides: 8 });
    wrap.cloth({ ...crown, r: crown.r.map((row) => row.map((v) => v + 0.0022)) }, { from: 0.004, to: 0.04 });
    const at = 0.62, n = normalAt(crown, 0.034, at), p = pointAt(crown, 0.034, at, 0.004), left = hf.u.clone().cross(n).normalize();
    for (const [turn, len] of [[0.5, 0.046], [2.55, 0.044], [1.55, 0.034]]) {
      const d = left.clone().multiplyScalar(Math.cos(turn)).addScaledVector(hf.u, Math.sin(turn)), e = n.clone().cross(d);
      const rows: Vector3[][] = [];
      for (let i = 0; i <= 24; i++) {
        const k = i / 24, half = 0.0125 * Math.sin(Math.PI * Math.min(1, k * 0.96 + 0.03)) * (0.72 + 0.42 * Math.abs(Math.sin(k * Math.PI * 3.5)));
        rows.push([-1, -0.5, 0, 0.5, 1].map((x) => p.clone().addScaledVector(d, len * k).addScaledVector(e, x * half).addScaledVector(n, 0.002 + 0.004 * Math.abs(x) + 0.008 * k * k)));
      }
      holly.grid(rows, false);
      holly.grid(rows.map((r) => [...r].reverse()), false);
    }
    for (const [x, y] of [[0, 0.004], [0.009, -0.005], [-0.008, -0.006]]) berries.ball(p.clone().addScaledVector(left, x).addScaledVector(hf.u, y).addScaledVector(n, 0.006), 0.0062);
    c.mesh(l.group, hat.build(), hatFelt, { offset: seat, cover: true });
    c.mesh(l.group, wrap.build(), band, { offset: seat });
    c.mesh(l.group, holly.build(), leaf, { offset: seat });
    c.mesh(l.group, berries.build(), berry, { offset: seat });
  }
}
