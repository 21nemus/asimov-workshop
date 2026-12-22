// Dinosaur onesie: green plush with a cream belly, a hood with eyes and felt teeth, plates down the
// back, clawed paws and feet, and a tail that takes its swing from the legs.
import { CatmullRomCurve3, Vector3 } from 'three';
import { Costume, SIDES } from './costume.ts';
import { clothBump, felt, plastic, velvet, wagging, waggingShadow } from './fabrics.ts';
import { frame, normalAt, pointAt, radiusAt, shapeTube } from './fit.ts';
import { Sewing } from './sewing.ts';
import { armFits, handPoint, legFits, mitten, outline, patch, stitch, swell, type PatchShape } from './suit.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function* dressDinosaur(c: Costume): Generator<void> {
  const bump = clothBump();
  const green = velvet('#3b7d3a', '#b9e07f', bump);
  const cream = velvet('#e8d9a6', '#fff6d6', bump);
  const orange = felt('#e8792b', bump);
  const white = felt('#f7f4ea', bump);
  const thread = plastic('#275c29');
  const torso = 'waist_yaw_link', head = 'neck_pitch_link';
  const wag = { value: new Vector3() };
  const upright = frame([-0.006, 0, 0]);

  /** A soft back plate: a pointed felt lens standing on the cloth along `along`. */
  const plate = (w: Sewing, base: Vector3, out: Vector3, along: Vector3, high: number, long: number, sway = 0) => {
    const u = along.clone().normalize(), o = out.clone().normalize(), side = u.clone().cross(o).normalize();
    const rows: Vector3[][] = [];
    for (let i = 0; i <= 9; i++) {
      const k = i / 9, s = Math.max(0.03, Math.pow(1 - k, 0.72) * (1 + 0.16 * Math.sin(k * Math.PI)));
      rows.push(Array.from({ length: 16 }, (_, j) => {
        const th = (2 * Math.PI * j) / 16;
        return base.clone().addScaledVector(o, high * k - 0.004).addScaledVector(u, Math.cos(th) * long * s + high * 0.16 * k * k).addScaledVector(side, -Math.sin(th) * 0.0085 * Math.sqrt(s));
      }));
    }
    w.grid(rows, true, () => sway);
  };
  /** A claw: a short cream horn curling along `dir`. */
  const claw = (w: Sewing, p: Vector3, dir: Vector3, down: Vector3, len: number, r: number) => {
    const path = Array.from({ length: 7 }, (_, i) => { const k = i / 6; return p.clone().addScaledVector(dir, len * k).addScaledVector(down, len * 0.3 * k * k); });
    w.rope(path, (k) => r * Math.max(0.05, Math.pow(1 - k, 0.6)), { sides: 10 });
  };

  // ---------- body ----------
  // Pear-shaped: the plush widens from the chest to a round belly.
  const pear = (t: number, th: number) => {
    const k = Math.exp(-(((t - 0.035) / 0.13) ** 2)), co = Math.cos(th);
    return (0.148 * k) / Math.hypot(co / (co > 0 ? 0.98 : 0.86), Math.sin(th));
  };
  const puffed = swell(c.fit(torso, upright, { from: -0.004, to: 0.338, ease: 0.012, smooth: 6, angles: 72 }), pear);
  // The seat: a baggy romper bottom that the legs grow out of.
  const r0 = (th: number) => radiusAt(puffed, 0.002, th) - 0.002;
  const seat = c.shell('pelvis_link', torso, shapeTube(upright, [
    { t: 0.004, front: r0(0), back: r0(Math.PI), side: r0(Math.PI / 2) },
    { t: -0.045, front: 0.142, back: 0.136, side: 0.168 },
    { t: -0.1, front: 0.132, back: 0.142, side: 0.187 },
    { t: -0.15, front: 0.116, back: 0.132, side: 0.186 },
    { t: -0.186, front: 0.088, back: 0.1, side: 0.164 },
  ], { rows: 22, angles: 72, power: 2.5 }), -0.17, 0);
  {
    const g = c.group(torso);
    const cloth = new Sewing();
    cloth.cloth(puffed, { fold: (t, th) => 0.0012 * (1 + Math.sin(th * 9 + t * 30)) });
    cloth.cloth(seat, { start: 'cap', fold: (t, th) => 0.0022 * (1 + Math.sin(th * 8 + Math.sin(t * 50) * 1.2)) * Math.min(1, -t / 0.05 + 0.05) });
    // A soft collar between the hood and the shoulders.
    const collar = shapeTube(frame([-0.014, 0, 0]), [{ t: 0.324, front: 0.074, back: 0.108, side: 0.126 }, { t: 0.35, front: 0.066, back: 0.098, side: 0.104 }, { t: 0.384, front: 0.062, back: 0.076, side: 0.068 }], { rows: 9, angles: 48, power: 2.2 });
    cloth.cloth(collar, { fold: (t, th) => 0.002 * (1 + Math.sin(t * 260 + Math.sin(th * 2))) });
    c.mesh(g, cloth.build(), green, { cover: true });

    // Cream belly, quilted into bands, in two pieces that meet at the waist.
    const patches = new Sewing(), seams = new Sewing();
    const quilt = (bands: number) => (k: number) => 0.0045 * Math.abs(Math.sin(k * Math.PI * bands));
    const chest: PatchShape = { from: 0.004, to: 0.292, half: (k) => (0.74 - 0.08 * k) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (k - 0.55) / 0.45) ** 2.4)), lift: 0.003, rows: 60, cols: 26, bulge: quilt(6) };
    const lap: PatchShape = { from: -0.186, to: 0.0, half: (k) => 0.72 * Math.sqrt(Math.max(0.0004, 1 - (1 - k) ** 2.6)), lift: 0.005, rows: 40, cols: 26, bulge: quilt(4) };
    patch(patches, puffed, chest);
    patch(patches, seat, lap);
    c.mesh(g, patches.build(), cream);
    stitch(seams, outline(puffed, chest, 0.045, 0.0044));
    c.mesh(g, seams.build(), thread, { cast: false });
  }

  yield;
  // ---------- tail ----------
  {
    const g = c.group(torso);
    const curve = new CatmullRomCurve3([V(-0.045, 0, -0.085), V(-0.13, 0, -0.105), V(-0.22, 0, -0.146), V(-0.31, 0, -0.196), V(-0.4, 0, -0.216), V(-0.475, 0, -0.192), V(-0.525, 0, -0.14)]);
    const radius = (k: number) => 0.088 * Math.pow(1 - k, 0.82) * (1 - 0.1 * k) + 0.007;
    const N = 44, C = 32, rows: Vector3[][] = [], lap: Vector3[][] = [];
    const at = (k: number) => { const p = curve.getPoint(k), tan = curve.getTangent(k); return { p, tan, up: V(-tan.z, 0, tan.x).multiplyScalar(tan.x < 0 ? -1 : 1) }; };
    for (let i = 0; i <= N; i++) {
      const k = i / N, { p, up } = at(k), r = i === N ? 0.0006 : radius(k) * (1 + 0.012 * Math.sin(k * 60));
      const ring = (from: number, to: number, n: number, lift: number) => Array.from({ length: n }, (_, j) => {
        const th = from + ((to - from) * j) / (n === C ? C : n - 1);
        return p.clone().addScaledVector(up, Math.cos(th) * (r + lift)).add(V(0, Math.sin(th) * (r + lift) * 0.94, 0));
      });
      rows.push(ring(0, 2 * Math.PI, C, 0));
      if (k > 0.12 && k < 0.95) lap.push(ring(Math.PI - 0.72, Math.PI + 0.72, 11, 0.0024 + 0.003 * Math.abs(Math.sin(k * 34))).map((q, j) => (j === 0 || j === 10 ? q.lerp(p, 0.08) : q)));
    }
    const plush = new Sewing(), under = new Sewing(), plates = new Sewing();
    plush.grid(rows, true, (i) => i / N);
    const first = Math.floor(0.12 * N) + 1;
    under.grid(lap, false, (i) => (i + first) / N);
    const count = 7;
    for (let i = 0; i < count; i++) {
      const k = 0.17 + (0.72 * i) / (count - 1), { p, tan, up } = at(k);
      plate(plates, p.clone().addScaledVector(up, radius(k)), up, tan, 0.05 * (1 - 0.72 * k), 0.031 * (1 - 0.62 * k), k);
    }
    const shadow = waggingShadow(wag);
    for (const [w, m] of [[plush, velvet('#3b7d3a', '#b9e07f', bump)], [under, velvet('#e8d9a6', '#fff6d6', bump)], [plates, felt('#e8792b', bump)]] as const) {
      const mesh = c.mesh(g, w.build(), wagging(m, wag), { cover: w === plush });
      mesh.customDepthMaterial = shadow;
      mesh.frustumCulled = false; // the shader moves it out of its resting bounds
    }

    // The legs drive it: the further one knee is ahead of the other, the further the tail swings to
    // the other side. A spring carries the swing, the tip follows late, and at rest it idles a little.
    const rig = c.robot.rig, a = new Vector3(), b = new Vector3();
    let near = 0, nearV = 0, tip = 0, tipV = 0, lift = 0, liftV = 0, lastZ = 0, time = 0;
    c.onUpdate.push((dt) => {
      if (dt <= 0) { wag.value.set(0, 0, 0); near = nearV = tip = tipV = lift = liftV = 0; return; }
      time += dt;
      const inv = g.matrixWorld;
      const ahead = (body: string, out: Vector3) => out.setFromMatrixPosition(rig.body(body).content.matrixWorld).sub(b.setFromMatrixPosition(inv)).dot(V(inv.elements[0], inv.elements[1], inv.elements[2]));
      const stride = Math.max(-0.16, Math.min(0.16, ahead('left_knee_link', a) - ahead('right_knee_link', a)));
      const aim = 1.7 * stride + 0.03 * Math.sin(time * 2.4);
      const z = b.setFromMatrixPosition(inv).y, heave = Math.max(-0.6, Math.min(0.6, (z - lastZ) / dt));
      lastZ = z;
      const h = Math.min(dt, 0.05) / 6;
      for (let i = 0; i < 6; i++) {
        nearV += (120 * (aim - near) - 9 * nearV) * h; near += nearV * h;
        tipV += (70 * (1.25 * near - tip) - 6 * tipV) * h; tip += tipV * h;
        liftV += (90 * (-0.05 * heave - lift) - 8 * liftV) * h; lift += liftV * h;
      }
      wag.value.set(Math.max(-0.3, Math.min(0.3, near)), Math.max(-0.34, Math.min(0.34, tip)), Math.max(-0.05, Math.min(0.05, lift)));
    });
  }

  yield;
  // ---------- plates down the back ----------
  {
    const plates = new Sewing();
    for (let i = 0; i < 6; i++) {
      const t = 0.292 - i * 0.052;
      plate(plates, pointAt(puffed, t, Math.PI, 0), normalAt(puffed, t, Math.PI), V(0, 0, -1), 0.04 + 0.012 * Math.sin((i / 5) * Math.PI), 0.029);
    }
    c.mesh(c.group(torso), plates.build(), orange);
  }

  yield;
  // ---------- arms and legs ----------
  for (const side of SIDES) {
    const s = side === 'left' ? 1 : -1;
    const cloth = (name: string, ...pieces: [Parameters<Sewing['cloth']>[0], Parameters<Sewing['cloth']>[1]?][]) => {
      const w = new Sewing();
      for (const [f, o] of pieces) w.cloth(f, o);
      c.mesh(c.group(`${side}_${name}`), w.build(), green, { cover: true });
    };
    const soft = (deep: number, n: number) => (t: number, th: number) => deep * (1 + Math.sin(t * n + Math.sin(th * 2) * 1.6));
    const arm = yield* armFits(c, side), leg = yield* legFits(c, side);
    cloth('shoulder_pitch_link', [arm.shoulder, { end: 'cap' }]);
    cloth('shoulder_roll_link', [arm.upper, { end: 'cap', fold: soft(0.002, 150) }]);
    cloth('shoulder_yaw_link', [arm.lower, { start: 'cap', fold: soft(0.0022, 160) }]);
    cloth('elbow_link', [arm.forearm, { start: 'cap', fold: soft(0.0018, 150) }]);
    const paw = mitten(side, 1.12), claws = new Sewing();
    for (const h of [0.021, 0.0, -0.021]) claw(claws, handPoint(0.078 - Math.abs(h) * 0.35, h, 0), handPoint(1, 0, 0), handPoint(0, 0, -s), 0.026, 0.0085);
    const wrist = c.group(`${side}_wrist_yaw_link`);
    paw.rope(Array.from({ length: 30 }, (_, j) => { const a = (2 * Math.PI * j) / 30; return handPoint(-0.014, Math.cos(a) * 0.034, Math.sin(a) * 0.028); }), () => 0.0135, { closed: true, sides: 12 });
    c.mesh(wrist, paw.build(), green, { cover: true });
    c.mesh(wrist, claws.build(), white);

    cloth('hip_pitch_link', [leg.hip, { end: 'cap' }]);
    cloth('hip_yaw_link', [leg.thigh, { start: 'cap', end: 'cap', fold: soft(0.003, 90) }]);
    cloth('knee_link', [swell(leg.shin, (t) => 0.063 * Math.exp(-(((t + 0.256) / 0.06) ** 2))), { end: 'cap', from: -0.252, fold: soft(0.003, 95) }]);
    // Big soft feet: three round toes, each with a claw, flat on the robot's own sole height.
    const feet = new Sewing(), nails = new Sewing();
    feet.cloth(leg.foot);
    feet.cloth(shapeTube(frame([-0.004, 0, 0]), [{ t: 0.004, front: 0.086, back: 0.058, side: 0.053 }, { t: 0.036, front: 0.064, back: 0.054, side: 0.052 }, { t: 0.05, front: 0.052, back: 0.044, side: 0.044 }, { t: 0.056, front: 0.036, back: 0.032, side: 0.032 }], { rows: 12, angles: 36, power: 2 }), { end: 'cap' });
    for (const y of [-0.036, 0, 0.036]) {
      const x = 0.128 - Math.abs(y) * 0.55;
      feet.ball(V(x, y, -0.004), 0.04, 0.0235, 0.0285, { rows: 12, cols: 20 });
      claw(nails, V(x + 0.031, y, -0.006), V(1, 0, 0), V(0, 0, -1), 0.026, 0.0095);
    }
    const ankle = c.group(`${side}_ankle_roll_link`);
    c.mesh(ankle, feet.build(), green, { cover: true });
    c.mesh(ankle, nails.build(), white);
  }

  yield;
  // ---------- hood ----------
  {
    const g = c.group(head);
    const f = frame([0.012, 0, 0]);
    const hood = c.shell(head, head, shapeTube(f, [
      { t: -0.056, front: 0.092, back: 0.088, side: 0.078 }, { t: 0.0, front: 0.101, back: 0.102, side: 0.086 }, { t: 0.05, front: 0.104, back: 0.107, side: 0.089 },
      { t: 0.1, front: 0.1, back: 0.104, side: 0.086 }, { t: 0.134, front: 0.084, back: 0.09, side: 0.072 }, { t: 0.158, front: 0.052, back: 0.058, side: 0.046 }, { t: 0.17, front: 0.012, back: 0.014, side: 0.012 },
    ], { rows: 46, angles: 72, power: 2.3 }), -0.03, 0.128);
    // The face opening: an oval around the visor, wide enough that the camera sees past it.
    const MID = 0.028, UP = 0.072, DOWN = 0.081, WIDE = 0.98;
    const half = (t: number) => WIDE * Math.sqrt(Math.max(0, 1 - ((t - MID) / (t > MID ? UP : DOWN)) ** 2));
    const cloth = new Sewing(), COLS = 64;
    cloth.grid(hood.t.map((t) => { const o = Math.max(half(t), 0.0005); return Array.from({ length: COLS + 1 }, (_, j) => pointAt(hood, t, o + ((2 * Math.PI - 2 * o) * j) / COLS)); }), false);
    // Lining, so the hood is not hollow when seen from the front.
    cloth.grid(hood.t.map((t) => { const o = Math.max(half(t), 0.0005); return Array.from({ length: COLS + 1 }, (_, j) => pointAt(hood, t, 2 * Math.PI - o - ((2 * Math.PI - 2 * o) * j) / COLS, -0.005)); }), false);
    cloth.rope(Array.from({ length: 72 }, (_, i) => { const a = (2 * Math.PI * i) / 72, z = Math.cos(a); return pointAt(hood, MID + z * (z > 0 ? UP : DOWN), WIDE * Math.sin(a), -0.001); }), () => 0.0085, { sides: 12, closed: true });
    // Upper jaw over the visor, brows, and a cheek on each side.
    cloth.ball(V(0.095, 0, 0.127), 0.075, 0.066, 0.0285, { rows: 16, cols: 30, bump: (d) => 0.05 * Math.max(0, d.x) * Math.max(0, d.z) });
    for (const s of [1, -1]) {
      cloth.ball(V(0.15, s * 0.021, 0.1465), 0.0125, 0.0105, 0.0075, { rows: 9, cols: 14 });
      cloth.ball(V(0.044, s * 0.043, 0.158), 0.032, 0.028, 0.03, { rows: 14, cols: 22 });
    }
    c.mesh(g, cloth.build(), green, { cover: true });
    // Felt teeth along the lip of the jaw.
    const teeth = new Sewing();
    for (let i = 0; i < 11; i++) {
      const th = ((i - 5) / 5) * 1.32, x = 0.095 + 0.067 * Math.cos(th), y = 0.058 * Math.sin(th);
      const out = V(Math.cos(th), Math.sin(th), 0), along = V(-Math.sin(th), Math.cos(th), 0), long = 0.021 * (i % 2 ? 0.78 : 1);
      teeth.grid(Array.from({ length: 5 }, (_, r) => { const k = r / 4, w = 0.0078 * Math.max(0.05, 1 - k ** 1.4); return Array.from({ length: 10 }, (_, j) => { const a = (2 * Math.PI * j) / 10; return V(x, y, 0.1165 - long * k).addScaledVector(along, Math.cos(a) * w).addScaledVector(out, Math.sin(a) * w * 0.42 - 0.004 * k); }); }));
    }
    const eyes = new Sewing(), pupils = new Sewing(), glint = new Sewing();
    for (const s of [1, -1]) {
      const p = V(0.063, s * 0.0465, 0.1625);
      eyes.ball(p, 0.0205, 0.0205, 0.0205, { rows: 14, cols: 20 });
      const look = V(0.93, s * 0.2, 0.2).normalize();
      pupils.ball(p.clone().addScaledVector(look, 0.0118), 0.0106, 0.0108, 0.0125, { rows: 12, cols: 16 });
      glint.ball(p.clone().add(V(0.0205, s * 0.0045 - 0.002, 0.0095)), 0.0028);
    }
    const nostrils = new Sewing();
    for (const s of [1, -1]) nostrils.ball(V(0.1602, s * 0.0215, 0.148), 0.0028, 0.0042, 0.0034);
    c.mesh(g, teeth.build(), white);
    c.mesh(g, eyes.build(), plastic('#fbfaf2'));
    c.mesh(g, pupils.build(), plastic('#121512'));
    c.mesh(g, glint.build(), plastic('#ffffff'), { cast: false });
    c.mesh(g, nostrils.build(), felt('#235c26', bump), { cast: false });
    // Plates over the crown and down the back of the hood.
    const crest = new Sewing();
    for (const [th, high] of [[-0.1, 0.03], [0.45, 0.038], [1.0, 0.044], [1.55, 0.044], [2.1, 0.04]] as const) {
      // Around the hood in the middle plane, measured from straight up towards the back.
      const out = V(-Math.sin(th), 0, Math.cos(th));
      let p = V(0.004, 0, 0.055);
      for (let d = 0.03; d < 0.14; d += 0.002) {
        const q = V(0.004, 0, 0.055).addScaledVector(out, d);
        const t = q.z, r = t < hood.t[hood.t.length - 1] ? radiusAt(hood, t, q.x < 0.012 ? Math.PI : 0) : 0;
        if (Math.abs(q.x - 0.012) > r) break;
        p = q;
      }
      plate(crest, p, out, V(-Math.cos(th), 0, -Math.sin(th)), high, 0.027);
    }
    c.mesh(g, crest.build(), orange);
  }
}
