// Santa: fitted red velvet with fur trim, belt, boots, mittens, a hat with a loose tail, a beard
// that starts below the camera, and a sack of presents.
import { CatmullRomCurve3, Vector3 } from 'three';
import { Costume, SIDES } from './costume.ts';
import { clothBump, furMaterial, gold, leather, swaying, velvet } from './fabrics.ts';
import { frame, normalAt, pointAt, radiusAt, shapeTube, type Fit } from './fit.ts';
import { Sewing, seeded } from './sewing.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function dressSanta(c: Costume): void {
  const rand = seeded(2412);
  const bump = clothBump();
  const red = velvet('#a00c17', '#ff6a58', bump);
  const white = furMaterial();
  const black = leather('#17171a');
  const brass = gold();
  const burlap = velvet('#8a6a42', '#d9b98a', bump);

  // ---------- coat ----------
  const torso = 'waist_yaw_link';
  const upright = frame([-0.006, 0, 0]);
  const coat = c.fit(torso, upright, { from: -0.004, to: 0.338, ease: 0.008, smooth: 5 });
  {
    const g = c.group(torso);
    const cloth = new Sewing();
    // Soft gathers above the belt, none on the chest.
    cloth.cloth(coat, { fold: (t, th) => 0.0022 * Math.max(0, 1 - t / 0.12) * (1 + Math.sin(th * 17)) });
    c.mesh(g, cloth.build(), red, { cover: true });
    const trim = new Sewing();
    trim.furRing(coat, 0.332, 0.019, rand, { lift: -0.004 });
    // The front edge of the coat.
    const front: Vector3[] = [], out: Vector3[] = [];
    for (let t = 0.02; t <= 0.325; t += 0.012) { front.push(pointAt(coat, t, 0, 0.002)); out.push(normalAt(coat, t, 0)); }
    trim.fur(front, out, 0.0135, rand, { closed: false });
    c.mesh(g, trim.build(), white, { cast: false });
    const buttons = new Sewing();
    for (const t of [0.09, 0.165, 0.24]) {
      const p = pointAt(coat, t, 0.33, 0.003);
      buttons.ball(p, 0.0085, 0.0085, 0.0085);
    }
    c.mesh(g, buttons.build(), brass);
  }
  // Belt over the seam between the coat and its skirt.
  const waist: Fit = { ...coat, t: [-0.022, -0.012, 0, 0.012, 0.02], r: [0, 0, 0, 0, 0].map(() => coat.r[1].map((v) => v + 0.007)) };
  {
    const g = c.group(torso);
    const strap = new Sewing();
    strap.cloth(waist);
    c.mesh(g, strap.build(), black);
    const x = pointAt(waist, 0, 0).x + 0.004;
    const buckle = new Sewing();
    const ring = [[-0.03, -0.027], [0.03, -0.027], [0.03, 0.025], [-0.03, 0.025]];
    ring.forEach(([y, z], i) => {
      const [y1, z1] = ring[(i + 1) % 4];
      buckle.rope([V(x, y, z), V(x, (y + y1) / 2, (z + z1) / 2), V(x, y1, z1)], () => 0.0055, { sides: 8 });
      buckle.ball(V(x, y, z), 0.0055);
    });
    buckle.rope([V(x + 0.002, -0.028, -0.001), V(x + 0.004, 0, -0.001), V(x + 0.002, 0.012, -0.001)], () => 0.0035, { sides: 6 });
    c.mesh(g, buckle.build(), brass);
  }
  // The skirt hangs from the belt and lags a little behind the walk.
  {
    const r0 = (th: number) => radiusAt(waist, 0, th) - 0.004;
    const skirt = shapeTube(upright, [
      { t: -0.012, front: r0(0), back: r0(Math.PI), side: r0(Math.PI / 2) },
      { t: -0.056, front: 0.088, back: 0.112, side: 0.158 },
      { t: -0.11, front: 0.106, back: 0.126, side: 0.18 },
      { t: -0.168, front: 0.122, back: 0.136, side: 0.186 },
    ], { rows: 18, angles: 72, power: 2.7 });
    const pivot = V(-0.006, 0, 0);
    const l = c.hang(torso, pivot, { stiffness: 70, damping: 8, limit: 0.09 });
    const cloth = new Sewing();
    const deep = (t: number) => Math.min(1, Math.max(0, (-0.04 - t) / 0.13));
    const fold = (t: number, th: number) => 0.005 * deep(t) * Math.sin(th * 11 + Math.sin(th * 3) * 1.4);
    cloth.cloth(skirt, { fold });
    c.mesh(l.group, cloth.build(), red, { offset: pivot, cover: true });
    const trim = new Sewing();
    trim.furRing(skirt, -0.166, 0.017, rand);
    const front: Vector3[] = [], out: Vector3[] = [];
    for (let t = -0.03; t >= -0.16; t -= 0.012) { front.push(pointAt(skirt, t, 0, 0.003)); out.push(normalAt(skirt, t, 0)); }
    trim.fur(front, out, 0.0135, rand, { closed: false });
    c.mesh(l.group, trim.build(), white, { offset: pivot, cast: false });
  }

  // ---------- arms ----------
  for (const side of SIDES) {
    const s = side === 'left' ? 1 : -1;
    const cloth = (body: string, fit: Fit, opts: Parameters<Sewing['cloth']>[1] = {}, mat = red) => {
      const w = new Sewing();
      w.cloth(fit, opts);
      return c.mesh(c.group(body), w.build(), mat, { cover: true });
    };
    cloth(`${side}_shoulder_pitch_link`, c.fit(`${side}_shoulder_pitch_link`, frame([0, 0, 0], [0, s, 0], [1, 0, 0]), { from: 0.012, to: 0.07, ease: 0.005, smooth: 9 }), { end: 'cap' });
    cloth(`${side}_shoulder_roll_link`, c.fit(`${side}_shoulder_roll_link`, frame([0, 0, 0]), { from: -0.118, to: 0.036, ease: 0.009, smooth: 9 }), { end: 'cap', fold: (t, th) => 0.0016 * (1 + Math.sin(t * 190 + Math.sin(th) * 2)) });
    cloth(`${side}_shoulder_yaw_link`, c.fit(`${side}_shoulder_yaw_link`, frame([0, 0, 0]), { from: -0.134, to: 0.014, ease: 0.008, smooth: 5 }), { start: 'cap', fold: (t, th) => 0.0018 * (1 + Math.sin(t * 210 + Math.sin(th * 2) * 1.5)) });
    const along: [number, number, number] = [0.766044, 0, -0.642788];
    const forearm = c.fit(`${side}_elbow_link`, frame([0, 0, 0], along, [0.642788, 0, 0.766044]), { from: -0.05, to: 0.106, ease: 0.008, smooth: 5 });
    cloth(`${side}_elbow_link`, forearm, { start: 'cap' });
    const cuff = new Sewing();
    cuff.furRing(forearm, 0.1, 0.017, rand);
    c.mesh(c.group(`${side}_elbow_link`), cuff.build(), white, { cast: false });
    // Mitten on the wrist, thumb inwards.
    const u = V(...along), up = V(0.642788, 0, 0.766044), y = V(0, 1, 0);
    const mitt = new Sewing();
    const at = (d: number, h: number, w: number) => u.clone().multiplyScalar(d).addScaledVector(up, h).addScaledVector(y, w);
    const palm: Vector3[][] = [];
    for (let i = 0; i <= 12; i++) {
      const k = i / 12, d = -0.036 + k * 0.126;
      const e = Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.max(0, (k - 0.45) / 0.55), 2)));
      const base = 0.78 + 0.22 * Math.min(1, Math.abs(k - 0.2) * 4);
      palm.push(Array.from({ length: 18 }, (_, j) => {
        const th = (2 * Math.PI * j) / 18;
        return at(d, Math.cos(th) * 0.036 * e * base, -Math.sin(th) * 0.027 * e * base);
      }));
    }
    mitt.grid(palm);
    mitt.rope([at(0.012, 0.012, -s * 0.014), at(0.032, 0.022, -s * 0.03), at(0.052, 0.026, -s * 0.037), at(0.064, 0.027, -s * 0.038)], (k) => 0.0145 * (k > 0.9 ? 0.55 : 1), { sides: 12 });
    mitt.ball(at(0.0635, 0.027, -s * 0.038), 0.0105);
    c.mesh(c.group(`${side}_wrist_yaw_link`), mitt.build(), black, { cover: true });

    // ---------- legs ----------
    cloth(`${side}_hip_pitch_link`, c.fit(`${side}_hip_pitch_link`, frame([0, 0, 0.004], [0, s, 0], [1, 0, 0]), { from: 0, to: 0.094, ease: 0.006 }), { end: 'cap' });
    cloth(`${side}_hip_yaw_link`, c.fit(`${side}_hip_yaw_link`, frame([0, 0, 0]), { from: -0.226, to: 0.074, ease: 0.008, smooth: 6 }), { start: 'cap', end: 'cap', fold: (t, th) => 0.0022 * (1 + Math.sin(t * 120 + Math.sin(th * 2) * 1.8)) });
    const shin = c.fit(`${side}_knee_link`, frame([-0.002, 0, 0]), { from: -0.262, to: 0.08, ease: 0.008, smooth: 6 });
    cloth(`${side}_knee_link`, shin, { end: 'cap', from: -0.165, fold: (t, th) => 0.0022 * (1 + Math.sin(t * 110 + Math.sin(th * 2) * 1.8)) });
    const boot: Fit = { ...shin, r: shin.r.map((row) => row.map((v) => Math.max(v + 0.003, 0.047))) };
    cloth(`${side}_knee_link`, boot, { to: -0.145 }, black);
    const top = new Sewing();
    top.furRing(boot, -0.152, 0.019, rand);
    c.mesh(c.group(`${side}_knee_link`), top.build(), white, { cast: false });
    // The sole stays at the robot's own foot height, so the boot never sinks into the floor.
    const foot = c.fit(`${side}_ankle_roll_link`, frame([0.02, 0, 0]), { from: -0.0305, to: 0.036, step: 0.006, ease: 0.007, smooth: 4 });
    cloth(`${side}_ankle_roll_link`, foot, { start: 'edge', end: 'edge' }, black);
    cloth(`${side}_ankle_roll_link`, shapeTube(frame([-0.004, 0, 0]), [{ t: 0.012, front: 0.062, back: 0.049, side: 0.045 }, { t: 0.064, front: 0.044, back: 0.043, side: 0.041 }], { rows: 7, angles: 36, power: 2 }), {}, black);
  }

  // ---------- head ----------
  const head = 'neck_pitch_link';
  const crown = c.fit(head, frame([0.012, 0, 0]), { from: 0.05, to: 0.132, ease: 0.006, smooth: 3, angles: 48 });
  // The band sits higher at the front, so the visor stays open.
  const brim = (th: number) => 0.012 * Math.cos(th);
  {
    const swing = c.hang(head, V(0.0, 0, 0.19), { stiffness: 60, damping: 4.5, limit: 0.055 });
    const offset = { value: swing.lag };
    const tail = new CatmullRomCurve3([V(0.012, 0, 0.09), V(0.01, -0.004, 0.13), V(0.006, -0.016, 0.172), V(0.004, -0.048, 0.205), V(0.01, -0.088, 0.196), V(0.018, -0.115, 0.158), V(0.022, -0.124, 0.112)]);
    const rows: Vector3[][] = [];
    const N = 34, C = 40;
    const normalRef = V(1, 0, 0);
    for (let i = 0; i <= N; i++) {
      const k = i / N, p = tail.getPoint(k), tan = tail.getTangent(k);
      const a = normalRef.clone().addScaledVector(tan, -normalRef.dot(tan)).normalize(), b = V(0, 0, 0).crossVectors(tan, a);
      normalRef.copy(a);
      const thin = Math.pow(1 - k, 1.05) * 0.88 + 0.12;
      const crease = 0.05 * Math.sin(k * 34) * Math.min(1, k * 4) * (1 - k * 0.6);
      rows.push(Array.from({ length: C }, (_, j) => {
        const th = (2 * Math.PI * j) / C;
        const own = radiusAt(crown, 0.095, th) + 0.003;
        const round = 0.075;
        const m = Math.min(1, k * 2.2);
        const r = (own * (1 - m) + round * m) * (k < 0.12 ? 1 : thin / (Math.pow(0.88, 1.05) * 0.88 + 0.12)) * (1 + crease * Math.sin(th * 2 + k * 9));
        return p.clone().addScaledVector(a, Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r);
      }));
    }
    const g = c.group(head);
    const hat = new Sewing();
    hat.grid(rows, true, (i) => Math.max(0, (i / N - 0.3) / 0.7));
    c.mesh(g, hat.build(), swaying(velvet('#a00c17', '#ff6a58', bump), offset), { cover: true });
    const band = new Sewing();
    band.furRing(crown, 0.086, 0.021, rand, { tilt: brim, lift: 0.003 });
    c.mesh(g, band.build(), white, { cast: false });
    const pom = new Sewing();
    const end = tail.getPoint(1);
    pom.ball(V(0, 0, 0), 0.02);
    for (let i = 0; i < 1500; i++) {
      const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      pom.hair(d.clone().multiplyScalar(0.018), d, 0.009 + rand() * 0.006, 0.0013, rand);
    }
    const ball = c.mesh(g, pom.build(), white);
    c.onUpdate.push(() => ball.position.copy(end).add(swing.lag));
    swing.group.visible = false;
    c.onUpdate.push((dt) => swing.update(dt, false));
    c.loose.splice(c.loose.indexOf(swing), 1);
  }

  // Beard: overlapping locks from ear to ear along the jaw, below the camera, falling on the chest.
  {
    const pivot = V(0.06, 0, -0.03);
    const l = c.hang(head, pivot, { stiffness: 120, damping: 9, limit: 0.07 });
    const jaw = c.fit(head, frame([0.012, 0, 0]), { from: -0.05, to: 0.06, ease: 0.004, smooth: 2 });
    const beard = new Sewing();
    const layers = [{ n: 45, len: 0.14, lift: 0.002, w: 0.0085 }, { n: 41, len: 0.112, lift: 0.008, w: 0.0082 }, { n: 35, len: 0.082, lift: 0.0135, w: 0.0078 }, { n: 27, len: 0.052, lift: 0.018, w: 0.007 }];
    for (const [li, y] of layers.entries()) for (let i = 0; i < y.n; i++) {
      const q = ((i + (li % 2) * 0.5) / (y.n - 1)) * 2 - 1; // -1 right ear, 1 left ear
      if (Math.abs(q) > 1) continue;
      const e = Math.abs(q), th = q * 1.66;
      const root = pointAt(jaw, -0.024 + 0.066 * Math.pow(e, 2.4), th, y.lift * (1 - 0.65 * e * e));
      const out = V(Math.cos(th), Math.sin(th), 0), side = V(-Math.sin(th), Math.cos(th), 0);
      const len = y.len * (1 - 0.6 * Math.pow(e, 1.6)) * (0.88 + rand() * 0.24);
      const curl = (rand() > 0.5 ? 1 : -1) * (0.003 + rand() * 0.005), start = rand() * 2;
      const path = Array.from({ length: 13 }, (_, k) => {
        const v = k / 12;
        return root.clone()
          .addScaledVector(out, 0.019 * Math.sin(v * 2.3) * (1 - e * 0.7))
          .addScaledVector(side, (Math.sin(start + v * 6) - Math.sin(start)) * curl * (0.3 + v))
          .add(V(0, -Math.sign(q) * Math.min(1, e * 1.5) * 0.034 * v * v, -len * v));
      });
      beard.rope(path, (k) => y.w * (1 - 0.35 * e) * Math.min(1, 0.35 + k * 5) * (1.05 - 0.93 * Math.pow(k, 1.7)), { sides: 8 });
    }
    // Moustache: swept locks from under the camera out over the cheeks.
    for (const s of [1, -1]) for (let j = 0; j < 7; j++) {
      const v = j / 6, on = (t: number, th: number, lift: number) => pointAt(jaw, t, s * th, lift);
      const pts = [on(-0.021 - v * 0.007, 0.03, 0.021), on(-0.022 - v * 0.012, 0.26, 0.0285), on(-0.031 - v * 0.013, 0.56, 0.0275), on(-0.031 - v * 0.012, 0.86, 0.0235), on(-0.019 - v * 0.009, 1.08, 0.02)];
      const path = new CatmullRomCurve3(pts).getPoints(16);
      beard.rope(path, (k) => 0.0062 * Math.min(1, 0.4 + k * 5) * (1.05 - 0.95 * Math.pow(k, 1.9)), { sides: 8 });
    }
    c.mesh(l.group, beard.build(), white, { offset: pivot });
  }

  // ---------- sack ----------
  {
    const l = c.hang(torso, V(-0.13, 0, 0.27), { stiffness: 110, damping: 9, limit: 0.05 });
    const pivot = V(-0.13, 0, 0.27);
    const sack = new Sewing();
    const rows: Vector3[][] = [];
    const prof: [number, number][] = [[0.0, 0.01], [0.004, 0.06], [0.02, 0.09], [0.06, 0.112], [0.11, 0.108], [0.155, 0.08], [0.185, 0.043], [0.198, 0.03], [0.212, 0.038], [0.232, 0.052]];
    const curve = new CatmullRomCurve3(prof.map(([h, r]) => V(r, 0, h)));
    for (let i = 0; i <= 30; i++) {
      const p = curve.getPoint(i / 30);
      rows.push(Array.from({ length: 40 }, (_, j) => {
        const th = (2 * Math.PI * j) / 40;
        const pleat = 1 + 0.09 * Math.sin(th * 9) * Math.max(0, (p.z - 0.11) / 0.12) + 0.03 * Math.sin(th * 3 + 1 + p.z * 30);
        const flat = Math.cos(th) > 0 ? 0.62 : 0.95; // flattened against the back
        return V(-0.185 + Math.cos(th) * p.x * pleat * flat, Math.sin(th) * p.x * pleat, 0.075 + p.z);
      }));
    }
    sack.grid(rows);
    c.mesh(l.group, sack.build(), burlap, { offset: pivot, cover: true });
    const cord = new Sewing();
    const loop = Array.from({ length: 24 }, (_, j) => { const th = (2 * Math.PI * j) / 24; return V(-0.185 + Math.cos(th) * 0.027, Math.sin(th) * 0.034, 0.272); });
    cord.rope(loop, () => 0.0045, { closed: true, sides: 8 });
    // Straps over the shoulders.
    for (const s of [1, -1]) {
      const pts = [V(-0.185, s * 0.03, 0.272), V(-0.115, s * 0.058, 0.33), V(-0.05, s * 0.074, 0.352), pointAt(coat, 0.305, s * 0.85, 0.008), pointAt(coat, 0.24, s * 0.95, 0.007), pointAt(coat, 0.16, s * 1.25, 0.007), pointAt(coat, 0.1, s * 1.7, 0.007), pointAt(coat, 0.085, s * 2.4, 0.007), V(-0.17, s * 0.06, 0.09)];
      cord.rope(new CatmullRomCurve3(pts).getPoints(46), () => 0.0062, { sides: 8 });
    }
    c.mesh(c.group(torso), cord.build(), leather('#5a3b1e'));
    // Parcels looking out of the sack.
    const gift = new Sewing(), ribbon = new Sewing();
    gift.box([-0.215, -0.034, 0.285], [-0.17, 0.004, 0.338]);
    ribbon.box([-0.2165, -0.018, 0.284], [-0.1685, -0.012, 0.3395]);
    ribbon.ball(V(-0.192, -0.015, 0.343), 0.009, 0.014, 0.006);
    c.mesh(l.group, gift.build(), leather('#1f6b46'), { offset: pivot });
    c.mesh(l.group, ribbon.build(), brass, { offset: pivot });
  }
}
