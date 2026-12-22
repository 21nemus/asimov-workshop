// Workshop mechanic: denim overalls over a flannel shirt, a leather tool belt that swings a little,
// work boots and gloves, and a cap. The tools are generic shapes, not Menlo's kit list.
import { CatmullRomCurve3, Vector3 } from 'three';
import { Costume, SIDES } from './costume.ts';
import { clothBump, denim, felt, gold, leather, plaid, plastic, steel, velvet } from './fabrics.ts';
import { frame, normalAt, pointAt, radiusAt, shapeTube, type Fit } from './fit.ts';
import { Sewing } from './sewing.ts';
import { armFits, block, glove, legFits, outline, patch, ribbon, spot, stitch, type PatchShape } from './suit.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function* dressMechanic(c: Costume): Generator<void> {
  const bump = clothBump();
  const shirt = plaid(bump, '#a8332b', '#2a1a1c', '#e8d6b0');
  const blue = denim(bump), turned = denim(bump, '#8ea6c6', 'rgba(235,242,252,');
  const tan = leather('#9a6431'), boot = leather('#6b3f1f'), rubber = plastic('#1d1c1b'), hide = leather('#b07c3c');
  const thread = plastic('#d9912f'), brass = gold(), metal = steel(), wood = plastic('#b98246'), redGrip = plastic('#c0271f'), yellow = plastic('#f0b51d');
  const canvas = velvet('#22304c', '#6f8ab8', bump), cream = velvet('#efe6d2', '#ffffff', bump);
  const torso = 'waist_yaw_link', head = 'neck_pitch_link';
  const upright = frame([-0.006, 0, 0]);
  const body = c.fit(torso, upright, { from: -0.004, to: 0.338, ease: 0.009, smooth: 5 });
  /** Is a point inside a fitted piece? */
  const within = (f: Fit, p: Vector3) => {
    const d = p.clone().sub(f.frame.origin), z = d.dot(f.frame.u), n = f.t.length - 1;
    return z >= f.t[0] && z <= f.t[n] && Math.hypot(d.dot(f.frame.a), d.dot(f.frame.b)) < radiusAt(f, z, Math.atan2(d.dot(f.frame.b), d.dot(f.frame.a)));
  };
  const over = (fit: Fit, by: number): Fit => ({ ...fit, r: fit.r.map((row) => row.map((v) => v + by)) });

  // ---------- shirt and overalls ----------
  const jeans = over(body, 0.0042);
  const r0 = (th: number) => radiusAt(jeans, 0.002, th) - 0.001;
  const seat = c.shell('pelvis_link', torso, shapeTube(upright, [
    { t: 0.004, front: r0(0), back: r0(Math.PI), side: r0(Math.PI / 2) },
    { t: -0.04, front: 0.1, back: 0.112, side: 0.146 },
    { t: -0.09, front: 0.11, back: 0.13, side: 0.188 },
    { t: -0.14, front: 0.108, back: 0.128, side: 0.192 },
    { t: -0.18, front: 0.086, back: 0.098, side: 0.172 },
  ], { rows: 22, angles: 72, power: 2.7 }), -0.165, 0);
  {
    const g = c.group(torso);
    const flannel = new Sewing({ even: true });
    flannel.cloth(body, { from: 0.06, fold: (t, th) => 0.0014 * (1 + Math.sin(th * 7 + t * 40)) });
    // Collar: two points turned down over the top of the shirt.
    const collar = shapeTube(frame([-0.014, 0, 0]), [{ t: 0.326, front: 0.072, back: 0.1, side: 0.088 }, { t: 0.348, front: 0.064, back: 0.09, side: 0.077 }, { t: 0.384, front: 0.06, back: 0.074, side: 0.064 }], { rows: 9, angles: 48, power: 2.2 });
    flannel.cloth(collar);
    for (const s of [1, -1]) {
      const n = 16, rows: Vector3[][] = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n, th = s * (0.1 + 2.5 * k), drop = k < 0.32 ? 0.05 - 0.03 * (k / 0.32) : 0.02 + 0.006 * Math.sin(((k - 0.32) / 0.68) * Math.PI);
        rows.push([0, 0.35, 0.7, 1].map((v) => pointAt(collar, 0.379 - drop * v, th, 0.004 + 0.012 * v)));
      }
      flannel.grid(s > 0 ? rows.map((r) => [...r].reverse()) : rows, false);
      flannel.grid((s > 0 ? rows : rows.map((r) => [...r].reverse())).map((r) => r.map((p) => p.clone().add(V(0, 0, -0.0012)))), false);
    }
    c.mesh(g, flannel.build(), shirt, { cover: true });

    const cloth = new Sewing(), seams = new Sewing();
    cloth.cloth(jeans, { from: -0.004, to: 0.096, fold: (_t, th) => 0.0012 * (1 + Math.sin(th * 13)) });
    cloth.cloth(seat, { start: 'cap', fold: (t, th) => 0.0016 * (1 + Math.sin(th * 9 + Math.sin(t * 60))) * Math.min(1, 0.05 - t / 0.05) });
    const bib: PatchShape = { from: 0.07, to: 0.246, half: (k) => 0.98 - 0.36 * Math.sqrt(k), lift: 0.0064, rows: 30, cols: 26 };
    const back: PatchShape = { from: 0.07, to: 0.17, half: (k) => 1.0 - 0.72 * k, at: Math.PI, lift: 0.0064, rows: 18, cols: 26 };
    patch(cloth, body, bib);
    patch(cloth, body, back);
    // Bib pocket, and side seams.
    const pocket: PatchShape = { from: 0.112, to: 0.196, half: () => 0.36, lift: 0.0098, rows: 14, cols: 14, bulge: (k, u) => 0.0035 * Math.sin(k * Math.PI * 0.8) * (1 - u * u) };
    patch(cloth, body, pocket);
    c.mesh(g, cloth.build(), blue, { cover: true });
    stitch(seams, outline(body, bib, 0.05, 0.0072));
    stitch(seams, outline(body, back, 0.06, 0.0072));
    stitch(seams, outline(body, pocket, 0.08, 0.0106));
    stitch(seams, Array.from({ length: 14 }, (_, i) => pointAt(body, 0.188, -0.3 + (0.6 * i) / 13, 0.0108)));
    stitch(seams, Array.from({ length: 12 }, (_, i) => pointAt(body, 0.12 + (0.066 * i) / 11, 0.1, 0.0138)));
    for (const s of [1, -1]) for (const d of [-0.02, 0.02]) stitch(seams, Array.from({ length: 16 }, (_, i) => pointAt(seat, -0.005 - 0.165 * (i / 15), s * (Math.PI / 2) + d, 0.004)));
    c.mesh(g, seams.build(), thread, { cast: false });

    // Straps over the shoulders, crossing at the back, held by brass buckles on the bib.
    const straps = new Sewing(), clips = new Sewing();
    for (const s of [1, -1]) {
      // Laid over the shirt and its collar: from the bib across the shoulder, crossing at the back.
      const side0 = pointAt(body, 0.222, s * 0.46).y * s;
      const across = new CatmullRomCurve3([V(side0, 0, 0), V(side0 + 0.022, 0, 0), V(0.099, 0, 0), V(0.062, 0, 0), V(s > 0 ? -0.018 : -0.02, 0, 0)]);
      const path: Vector3[] = [], out: Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const k = i / 64, a = -0.14 + k * (Math.PI + 0.14 + 0.72), y = s * across.getPoint(k).x;
        const dir = V(Math.cos(a), 0, Math.sin(a));
        let d = 0.03;
        while (d < 0.24 && [-0.008, 0, 0.008].some((e) => within(body, V(-0.015, y + e, 0.24).addScaledVector(dir, d + 0.001)))) d += 0.001;
        path.push(V(-0.015, y, 0.24).addScaledVector(dir, d + (k < 0.14 ? 0.0088 : k > 0.86 ? 0.0108 : 0.005) + (s > 0 && k > 0.7 ? 0.0032 : 0)));
        out.push(dir);
      }
      for (let pass = 0; pass < 4; pass++) for (let i = 1; i < 64; i++) path[i].lerp(path[i - 1].clone().add(path[i + 1]).multiplyScalar(0.5), 0.5);
      ribbon(straps, path, out, 0.0165, 0.003);
      const at = spot(body, 0.226, s * 0.465, 0.0135);
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at.p.clone().addScaledVector(at.side, x * 0.0185).addScaledVector(at.up, y * 0.0125));
      ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; clips.rope([p, p.clone().lerp(q, 0.5), q], () => 0.0024, { sides: 8 }); clips.ball(p, 0.0024); });
      clips.ball(at.p.clone().addScaledVector(at.up, -0.001), 0.0062, 0.0062, 0.0062);
    }
    for (const [t, th] of [[0.118, 0.33], [0.118, -0.33], [0.19, 0.33], [0.19, -0.33]]) clips.ball(pointAt(body, t, th, 0.0108), 0.0026);
    for (const s of [1, -1]) for (const t of [0.022, 0.05]) clips.ball(pointAt(jeans, t, s * 1.36, 0.004), 0.0062);
    c.mesh(g, straps.build(), blue);
    c.mesh(g, clips.build(), brass);

    // In the bib pocket: a pencil and a steel rule.
    const pencil = new Sewing(), tip = new Sewing(), rule = new Sewing();
    const a = spot(body, 0.186, 0.15, 0.0105);
    pencil.rope([a.p, a.p.clone().addScaledVector(a.up, 0.044)], () => 0.0036, { sides: 6 });
    tip.rope([a.p.clone().addScaledVector(a.up, 0.044), a.p.clone().addScaledVector(a.up, 0.05), a.p.clone().addScaledVector(a.up, 0.056)], (k) => 0.0036 * (1 - k * 0.92), { sides: 6 });
    const b = spot(body, 0.202, -0.17, 0.0082);
    block(rule, b.p, b.side.clone().multiplyScalar(0.0085), b.out.clone().multiplyScalar(0.0012), b.up.clone().multiplyScalar(0.032), { power: 8, cols: 20 });
    c.mesh(g, pencil.build(), yellow);
    c.mesh(g, tip.build(), wood);
    c.mesh(g, rule.build(), metal);
  }

  yield;
  // ---------- tool belt ----------
  {
    // It hangs from the hips, a touch lower on the right, and swings with the walk.
    const pivot = V(-0.006, 0, 0), l = c.hang(torso, pivot, { stiffness: 80, damping: 8, limit: 0.06 }), g = l.group;
    const band = new Sewing(), pouches = new Sewing(), seams = new Sewing(), rivets = new Sewing();
    const steelwork = new Sewing(), wooden = new Sewing(), red = new Sewing(), gold2 = new Sewing(), dark = new Sewing();
    const line = (th: number) => -0.036 + 0.007 * Math.sin(th);
    const n = 72, path: Vector3[] = [], out: Vector3[] = [];
    for (let i = 0; i <= n; i++) { const th = (2 * Math.PI * i) / n; path.push(pointAt(seat, line(th), th, 0.0066)); out.push(normalAt(seat, line(th), th)); }
    const up = (i: number) => V(0, 0, 1).addScaledVector(out[i], -out[i].z).normalize();
    ribbon(band, path, out, 0.0175, 0.0042);
    stitch(seams, path.map((p, i) => p.clone().addScaledVector(out[i], 0.0048).addScaledVector(up(i), 0.0135)));
    stitch(seams, path.map((p, i) => p.clone().addScaledVector(out[i], 0.0048).addScaledVector(up(i), -0.0135)));
    // Buckle in front.
    {
      const at = spot(seat, line(0), 0, 0.012), ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at.p.clone().addScaledVector(at.side, x * 0.024).addScaledVector(at.up, y * 0.0205));
      ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; gold2.rope([p, p.clone().lerp(q, 0.5), q], () => 0.0036, { sides: 8 }); gold2.ball(p, 0.0036); });
      gold2.rope([at.p.clone().addScaledVector(at.side, -0.022), at.p.clone().addScaledVector(at.side, 0.01).addScaledVector(at.out, 0.002)], () => 0.0026, { sides: 8 });
    }
    /** An open pouch hanging from the belt at angle `th`. */
    const pouch = (th: number, w: number, h: number, d: number, taper = 0.07) => {
      const at = spot(seat, line(th), th, 0.01 + d), mid = at.p.clone().addScaledVector(at.up, -0.012 - h);
      block(pouches, mid, at.side.clone().multiplyScalar(w), at.out.clone().multiplyScalar(d), at.up.clone().multiplyScalar(h), { taper, open: true, cols: 36 });
      const face = (x: number, y: number) => mid.clone().addScaledVector(at.side, x * w * (1 + taper * y)).addScaledVector(at.up, y * h).addScaledVector(at.out, d * (1 + taper * y) + 0.0007);
      stitch(seams, [face(-0.78, 0.86), face(-0.78, -0.8), face(0.78, -0.8), face(0.78, 0.86)]);
      for (const x of [-0.78, 0.78]) rivets.ball(face(x, 0.9), 0.0032);
      return { ...at, mid, top: mid.clone().addScaledVector(at.up, h), w, d };
    };
    const right = pouch(-0.66, 0.031, 0.043, 0.0155), left = pouch(0.66, 0.031, 0.036, 0.0155), rear = pouch(-2.45, 0.034, 0.05, 0.017);
    pouch(2.9, 0.026, 0.034, 0.013);
    // Front right: an open-ended spanner and two screwdrivers.
    const stand = (p: typeof right, x: number, y = 0) => p.top.clone().addScaledVector(p.side, x).addScaledVector(p.out, y);
    {
      const o = stand(right, 0.015, -0.002).addScaledVector(right.up, -0.03);
      block(steelwork, o.clone().addScaledVector(right.up, 0.028), right.side.clone().multiplyScalar(0.0062), right.out.clone().multiplyScalar(0.0026), right.up.clone().multiplyScalar(0.034), { power: 3, cols: 20 });
      const h = o.clone().addScaledVector(right.up, 0.072), jaw: Vector3[] = [];
      for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 - 2.35 + (4.7 * i) / 16 + 0.26; jaw.push(h.clone().addScaledVector(right.side, Math.cos(a) * 0.0098).addScaledVector(right.up, Math.sin(a) * 0.0098)); }
      const flat = jaw.map((p) => p.clone().sub(h).normalize());
      ribbon(steelwork, jaw, flat, 0.0032, 0.0052);
      for (const [x, y, long, w] of [[-0.014, 0.003, 0.03, 'red'], [-0.001, -0.006, 0.024, 'yellow']] as const) {
        const q = stand(right, x, y), into = w === 'red' ? red : dark;
        into.rope(Array.from({ length: 12 }, (_, i) => q.clone().addScaledVector(right.up, -0.012 + (long + 0.012) * (i / 11))), (k) => 0.0062 * (k > 0.95 ? 0.4 : k > 0.86 ? 0.8 : 1) * (0.88 + 0.12 * Math.sin(k * 9)), { sides: 8 });
      }
    }
    // Front left: a tape measure clipped over the pouch, and a few bolts in it.
    {
      const m = left.mid.clone().addScaledVector(left.out, left.d + 0.013).addScaledVector(left.up, 0.004);
      const yel = new Sewing();
      block(yel, m, left.side.clone().multiplyScalar(0.021), left.up.clone().multiplyScalar(0.02), left.out.clone().multiplyScalar(0.011), { power: 4.5, cols: 32 });
      block(dark, m.clone().addScaledVector(left.out, 0.0108), left.side.clone().multiplyScalar(0.0125), left.up.clone().multiplyScalar(0.0125), left.out.clone().multiplyScalar(0.0012), { power: 2, cols: 28 });
      block(steelwork, m.clone().addScaledVector(left.side, -0.0225).addScaledVector(left.up, -0.0165), left.side.clone().multiplyScalar(0.0035), left.up.clone().multiplyScalar(0.001), left.out.clone().multiplyScalar(0.0062), { power: 8, cols: 16 });
      c.mesh(g, yel.build(), yellow, { offset: pivot });
      for (const [x, y, z] of [[-0.012, 0.002, 0.004], [0.004, -0.004, 0.007], [0.016, 0.003, 0.003]]) {
        const q = stand(left, x, y).addScaledVector(left.up, z);
        block(steelwork, q, left.side.clone().multiplyScalar(0.0056), left.out.clone().multiplyScalar(0.0056), left.up.clone().multiplyScalar(0.0032), { power: 2.4, cols: 6 });
        steelwork.rope([q.clone().addScaledVector(left.up, -0.02), q], () => 0.0028, { sides: 8 });
      }
    }
    // Rear right: pliers.
    for (const s of [1, -1]) {
      const q = stand(rear, s * 0.004, 0);
      red.rope(Array.from({ length: 12 }, (_, i) => { const k = i / 11; return q.clone().addScaledVector(rear.up, -0.01 + 0.05 * k).addScaledVector(rear.side, s * (0.004 + 0.011 * Math.sin(k * 2.2))); }), (k) => 0.0052 * (k > 0.95 ? 0.5 : 1), { sides: 10 });
    }
    // Rear left: a claw hammer in a steel loop.
    {
      const at = spot(seat, line(2.2), 2.2, 0.026), top = at.p.clone().addScaledVector(at.up, 0.034);
      wooden.rope(Array.from({ length: 16 }, (_, i) => top.clone().addScaledVector(at.up, -0.158 * (i / 15))), (k) => 0.0072 + 0.0026 * Math.sin(Math.max(0, k - 0.45) * 5.4) * (k > 0.97 ? 0.4 : 1), { sides: 12 });
      const hd = top.clone().addScaledVector(at.up, 0.004);
      block(steelwork, hd, at.up.clone().multiplyScalar(0.0105), at.out.clone().multiplyScalar(0.0095), at.side.clone().multiplyScalar(0.0125), { power: 4, cols: 24 });
      steelwork.rope([0.01, 0.022, 0.024, 0.036].map((x) => hd.clone().addScaledVector(at.side, x)), (k) => (k < 0.6 ? 0.0075 : 0.0118), { sides: 18 });
      block(steelwork, hd.clone().addScaledVector(at.side, 0.036), at.up.clone().multiplyScalar(0.0118), at.out.clone().multiplyScalar(0.0118), at.side.clone().multiplyScalar(0.0022), { power: 2, cols: 20 });
      for (const s of [1, -1]) steelwork.rope(Array.from({ length: 9 }, (_, i) => { const k = i / 8; return hd.clone().addScaledVector(at.side, -0.01 - 0.036 * k).addScaledVector(at.up, 0.003 - 0.017 * k * k).addScaledVector(at.out, s * (0.0035 + 0.004 * k)); }), (k) => 0.0056 * (1 - 0.6 * k), { sides: 8 });
      const ring = Array.from({ length: 24 }, (_, j) => { const a = (2 * Math.PI * j) / 24; return at.p.clone().addScaledVector(at.side, Math.cos(a) * 0.017).addScaledVector(at.out, Math.sin(a) * 0.014 - 0.004).addScaledVector(at.up, -0.004); });
      steelwork.rope(ring, () => 0.0024, { closed: true, sides: 8 });
    }
    const lay = (w: Sewing, m: Parameters<Costume['mesh']>[2], cover = false) => { if (!w.empty) c.mesh(g, w.build(), m, { offset: pivot, cover }); };
    lay(band, tan); lay(pouches, tan); lay(seams, cream); lay(rivets, brass);
    lay(steelwork, metal); lay(wooden, wood); lay(red, redGrip); lay(gold2, brass); lay(dark, rubber);
  }

  yield;
  // ---------- arms and legs ----------
  for (const side of SIDES) {
    const s = side === 'left' ? 1 : -1;
    const put = (name: string, mat: Parameters<Costume['mesh']>[2], ...pieces: [Fit, Parameters<Sewing['cloth']>[1]?][]) => {
      const w = new Sewing({ even: mat === shirt });
      for (const [f, o] of pieces) w.cloth(f, o);
      return c.mesh(c.group(`${side}_${name}`), w.build(), mat, { cover: true });
    };
    const crease = (deep: number, n: number) => (t: number, th: number) => deep * (1 + Math.sin(t * n + Math.sin(th * 2 + 0.6) * 1.7));
    const arm = yield* armFits(c, side), leg = yield* legFits(c, side);
    put('shoulder_pitch_link', shirt, [arm.shoulder, { end: 'cap' }]);
    put('shoulder_roll_link', shirt, [arm.upper, { end: 'cap', fold: crease(0.0018, 170) }]);
    put('shoulder_yaw_link', shirt, [arm.lower, { start: 'cap', fold: crease(0.002, 190) }]);
    // Sleeve with a buttoned cuff.
    put('elbow_link', shirt, [arm.forearm, { start: 'cap', fold: crease(0.0016, 170) }], [over(arm.forearm, 0.004), { from: 0.07, to: 0.1 }]);
    const wrist = c.group(`${side}_wrist_yaw_link`);
    c.mesh(wrist, glove(side).build(), hide, { cover: true });
    const hem = new Sewing();
    for (let k = 0; k < 2; k++) stitch(hem, Array.from({ length: 24 }, (_, j) => { const a = (2 * Math.PI * j) / 24; return pointAt(arm.forearm, 0.076 + k * 0.018, a, 0.0046); }), true);
    c.mesh(c.group(`${side}_elbow_link`), hem.build(), cream, { cast: false });

    put('hip_pitch_link', blue, [leg.hip, { end: 'cap' }]);
    put('hip_yaw_link', blue, [leg.thigh, { start: 'cap', end: 'cap', fold: crease(0.0026, 100) }]);
    // Trouser leg with a turned-up hem, and a double knee.
    const cuffs = over(leg.shin, 0.0075);
    put('knee_link', blue, [leg.shin, { end: 'cap', from: -0.19, fold: crease(0.0026, 105) }]);
    put('knee_link', turned, [{ ...cuffs, r: cuffs.r.map((row) => row.map((v) => Math.max(v, 0.054))) }, { from: -0.215, to: -0.18 }]);
    const pad: PatchShape = { from: -0.12, to: 0.03, half: () => 0.95, lift: 0.0072, rows: 18, cols: 18 };
    const knee = new Sewing(), seams = new Sewing();
    patch(knee, leg.shin, pad);
    stitch(seams, outline(leg.shin, pad, 0.07, 0.008));
    for (const d of [-0.05, 0.05]) stitch(seams, Array.from({ length: 16 }, (_, i) => pointAt(leg.thigh, -0.19 + 0.2 * (i / 15), s * (Math.PI / 2) + d, 0.0056)));
    c.mesh(c.group(`${side}_knee_link`), knee.build(), blue);
    c.mesh(c.group(`${side}_knee_link`), seams.build(), thread, { cast: false });

    // Work boots: a shaft on the shin, a round toe, a rubber sole at the robot's own sole height.
    put('knee_link', boot, [{ ...leg.shin, r: leg.shin.r.map((row) => row.map((v) => Math.max(v + 0.001, 0.045))) }, { to: -0.195 }]);
    const foot = new Sewing(), sole = new Sewing(), laces = new Sewing(), eyelets = new Sewing();
    foot.cloth(leg.foot);
    foot.cloth(shapeTube(frame([-0.004, 0, 0]), [{ t: 0.012, front: 0.07, back: 0.053, side: 0.047 }, { t: 0.05, front: 0.052, back: 0.05, side: 0.046 }, { t: 0.076, front: 0.047, back: 0.048, side: 0.045 }], { rows: 9, angles: 36, power: 2 }));
    foot.ball(V(0.113, 0, -0.004), 0.043, 0.0475, 0.0265, { rows: 14, cols: 28 });
    const rim = { ...leg.foot, r: leg.foot.r.map((row) => row.map((v) => v + 0.0065)) };
    sole.cloth(rim, { to: -0.016 });
    for (let i = 0; i < 4; i++) {
      const x = 0.088 - i * 0.0135, z = 0.034 + i * 0.0085;
      laces.rope([V(x, 0.021, z - 0.003), V(x + 0.002, 0.01, z + 0.0035), V(x + 0.002, -0.01, z + 0.0035), V(x, -0.021, z - 0.003)], () => 0.0021, { sides: 7 });
      for (const y of [0.022, -0.022]) eyelets.ball(V(x, y, z - 0.003), 0.0027);
    }
    const ankle = c.group(`${side}_ankle_roll_link`);
    c.mesh(ankle, foot.build(), boot, { cover: true });
    c.mesh(ankle, sole.build(), rubber, { cover: true });
    c.mesh(ankle, laces.build(), thread);
    c.mesh(ankle, eyelets.build(), brass);
  }

  yield;
  // ---------- cap ----------
  {
    const g = c.group(head), f = frame([0.008, 0, 0]);
    const dome = c.shell(head, head, shapeTube(f, [
      { t: 0.084, front: 0.1, back: 0.099, side: 0.08 }, { t: 0.11, front: 0.099, back: 0.098, side: 0.079 }, { t: 0.138, front: 0.088, back: 0.086, side: 0.07 }, { t: 0.157, front: 0.066, back: 0.064, side: 0.053 }, { t: 0.168, front: 0.036, back: 0.036, side: 0.03 }, { t: 0.1715, front: 0.003, back: 0.003, side: 0.003 },
    ], { rows: 26, angles: 60, power: 2.35 }), 0.086, 0.128);
    const crown = new Sewing(), seams = new Sewing(), brim = new Sewing();
    crown.cloth(dome);
    crown.ball(V(0.008, 0, 0.172), 0.0075, 0.0075, 0.0036);
    c.mesh(g, crown.build(), canvas, { cover: true });
    for (let i = 0; i < 6; i++) { const th = (i * Math.PI) / 3 + Math.PI / 6; for (const d of [-0.03, 0.03]) stitch(seams, Array.from({ length: 14 }, (_, k) => { const t = 0.088 + 0.074 * (k / 13); return pointAt(dome, t, th + d * (1 + k * 0.06), 0.0008); })); }
    // Bill: a curved sheet out over the visor, high enough to leave the camera's view open.
    const top: Vector3[][] = [], low: Vector3[][] = [], N = 24, M = 10, edge: Vector3[] = [], lines: Vector3[][] = [[], [], []];
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, th = u * 1.12, root = pointAt(dome, 0.093, th, -0.004);
      const reach = 0.074 * Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.6), 0.6);
      const at = (k: number, dz: number) => V(root.x + reach * k, root.y * (1 + 0.05 * k), root.z - 0.014 * u * u * k - 0.01 * k * k + dz);
      top.push(Array.from({ length: M + 1 }, (_, j) => at(j / M, 0.0022)));
      low.push(Array.from({ length: M + 1 }, (_, j) => at(j / M, -0.0022)).reverse());
      edge.push(at(1, 0));
      if (i > 1 && i < N - 1) lines.forEach((l, q) => l.push(at(0.86 - 0.22 * q, 0.0026)));
    }
    brim.grid(top.map((r) => [...r].reverse()), false);
    brim.grid(low.map((r) => [...r].reverse()), false);
    brim.rope(edge, () => 0.0026, { sides: 8 });
    for (const l of lines) stitch(seams, l);
    c.mesh(g, brim.build(), canvas, { cover: true });
    c.mesh(g, seams.build(), cream, { cast: false });
    // Badge: a stitched gear wheel on a cream patch. No maker's mark.
    const badge = new Sewing(), gear = new Sewing(), b = spot(dome, 0.122, 0, 0.001);
    const up = normalAt(dome, 0.122, 0).cross(b.side).normalize(), n = normalAt(dome, 0.122, 0);
    if (up.z < 0) up.negate();
    block(badge, b.p, b.side.clone().multiplyScalar(0.0265), up.clone().multiplyScalar(0.021), n.clone().multiplyScalar(0.0022), { power: 2, cols: 40 });
    const wheel = (r: (i: number) => number, lift: number, count: number) => Array.from({ length: count }, (_, i) => { const a = (2 * Math.PI * i) / count; return b.p.clone().addScaledVector(b.side, Math.cos(a) * r(i)).addScaledVector(up, Math.sin(a) * r(i)).addScaledVector(n, lift); });
    const tooth = (i: number) => (i % 6 < 3 ? 0.0142 : 0.011);
    gear.grid([wheel(() => 0.0048, 0.0022, 48), wheel(() => 0.0048, 0.0036, 48), wheel(tooth, 0.0036, 48), wheel(tooth, 0.002, 48)].map((r) => [...r].reverse()));
    c.mesh(g, badge.build(), cream);
    c.mesh(g, gear.build(), felt('#d8622a', bump));
  }
}
