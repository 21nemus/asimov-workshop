// What every full suit shares: one fitted tube per limb segment, mittens and gloves for the wrist,
// patches sewn onto a garment, and rounded blocks for soles, pouches and tools. The fits take the
// longest, so they too hand over between two pieces (see wardrobe.ts).
import { Vector3 } from 'three';
import type { Costume, SideName } from './costume.ts';
import { frame, normalAt, pointAt, type Fit } from './fit.ts';
import { Sewing } from './sewing.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Along the forearm, in the elbow and wrist frames, and the direction square to it (thumb up). */
const ALONG: [number, number, number] = [0.766044, 0, -0.642788];
const ACROSS: [number, number, number] = [0.642788, 0, 0.766044];
const outward = (side: SideName) => (side === 'left' ? 1 : -1);

export interface ArmFits { shoulder: Fit; upper: Fit; lower: Fit; forearm: Fit }

/** Sleeve pieces from the shoulder cap to the wrist, each in its own body's frame. */
export function* armFits(c: Costume, side: SideName): Generator<void, ArmFits> {
  const shoulder = c.fit(`${side}_shoulder_pitch_link`, frame([0, 0, 0], [0, outward(side), 0], [1, 0, 0]), { from: 0.012, to: 0.07, ease: 0.005, smooth: 9 });
  const upper = c.fit(`${side}_shoulder_roll_link`, frame([0, 0, 0]), { from: -0.118, to: 0.036, ease: 0.009, smooth: 9 });
  yield;
  const lower = c.fit(`${side}_shoulder_yaw_link`, frame([0, 0, 0]), { from: -0.134, to: 0.014, ease: 0.008, smooth: 5 });
  const forearm = c.fit(`${side}_elbow_link`, frame([0, 0, 0], ALONG, ACROSS), { from: -0.05, to: 0.106, ease: 0.008, smooth: 5 });
  yield;
  return { shoulder, upper, lower, forearm };
}

export interface LegFits { hip: Fit; thigh: Fit; shin: Fit; foot: Fit }

/** Trouser pieces and the foot. The foot stops at the robot's own sole, so nothing sinks in. */
export function* legFits(c: Costume, side: SideName): Generator<void, LegFits> {
  const hip = c.fit(`${side}_hip_pitch_link`, frame([0, 0, 0.004], [0, outward(side), 0], [1, 0, 0]), { from: 0, to: 0.094, ease: 0.006 });
  const thigh = c.fit(`${side}_hip_yaw_link`, frame([0, 0, 0]), { from: -0.226, to: 0.074, ease: 0.008, smooth: 6 });
  yield;
  const shin = c.fit(`${side}_knee_link`, frame([-0.002, 0, 0]), { from: -0.262, to: 0.08, ease: 0.008, smooth: 6 });
  yield;
  const foot = c.fit(`${side}_ankle_roll_link`, frame([0.02, 0, 0]), { from: -0.0305, to: 0.036, step: 0.006, ease: 0.007, smooth: 4 });
  yield;
  return { hip, thigh, shin, foot };
}

/** A point on the hand: `d` along the forearm, `h` towards the thumb side up, `w` sideways. */
export function handPoint(d: number, h: number, w: number): Vector3 {
  return V(...ALONG).multiplyScalar(d).addScaledVector(V(...ACROSS), h).addScaledVector(V(0, 1, 0), w);
}

/** Palm of a mitten from the wrist (k = 0) towards the fingertips (k = 1), closed at `end`. */
function palm(w: Sewing, end: number, grow: number): void {
  const rows: Vector3[][] = [];
  for (let i = 0; i <= 12; i++) {
    const k = i / 12, d = -0.036 + k * end;
    const e = Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.max(0, (k - 0.45) / 0.55), 2)));
    const base = 0.78 + 0.22 * Math.min(1, Math.abs(k - 0.2) * 4);
    rows.push(Array.from({ length: 18 }, (_, j) => {
      const th = (2 * Math.PI * j) / 18;
      return handPoint(d, Math.cos(th) * 0.036 * e * base * grow, -Math.sin(th) * 0.027 * e * base * grow);
    }));
  }
  w.grid(rows);
}

/** A mitten on the wrist, thumb inwards. */
export function mitten(side: SideName, grow = 1): Sewing {
  const s = outward(side), w = new Sewing();
  palm(w, 0.126, grow);
  w.rope([handPoint(0.012, 0.012, -s * 0.014), handPoint(0.032, 0.022, -s * 0.03), handPoint(0.052, 0.026, -s * 0.037), handPoint(0.064, 0.027, -s * 0.038)], (k) => 0.0145 * (k > 0.9 ? 0.55 : 1) * grow, { sides: 12 });
  w.ball(handPoint(0.0635, 0.027, -s * 0.038), 0.0105 * grow);
  return w;
}

/** A work glove: a short palm, four curled fingers and a thumb. */
export function glove(side: SideName): Sewing {
  const s = outward(side), w = new Sewing();
  palm(w, 0.112, 1);
  w.rope(Array.from({ length: 30 }, (_, j) => { const a = (2 * Math.PI * j) / 30; return handPoint(-0.016, Math.cos(a) * 0.035, Math.sin(a) * 0.029); }), () => 0.0105, { closed: true, sides: 12 });
  for (let f = 0; f < 4; f++) {
    const h = 0.0235 - f * 0.0155, len = [0.036, 0.042, 0.039, 0.03][f];
    const path = Array.from({ length: 7 }, (_, i) => { const k = i / 6; return handPoint(0.048 + len * Math.sin(k * 1.35), h * (1 - 0.12 * k), -s * (0.002 + 0.026 * k * k)); });
    w.rope(path, (k) => 0.0092 * (k > 0.97 ? 0.35 : k > 0.8 ? 0.85 : 1), { sides: 10 });
  }
  w.rope([handPoint(0.004, 0.014, -s * 0.014), handPoint(0.022, 0.026, -s * 0.03), handPoint(0.04, 0.031, -s * 0.036), handPoint(0.052, 0.031, -s * 0.037)], (k) => 0.0112 * (k > 0.97 ? 0.35 : 1), { sides: 10 });
  return w;
}

export interface PatchShape { from: number; to: number; half: (k: number) => number; at?: number; lift?: number; rows?: number; cols?: number; bulge?: (k: number, u: number) => number }

/** A piece sewn onto a garment: `half` is its half width in radians at each height (k from 0 to 1). */
export function patch(w: Sewing, fit: Fit, p: PatchShape): void {
  const { rows = 18, cols = 18, lift = 0.0035, at = 0 } = p;
  const line = (k: number, sunk: boolean) => {
    const t = p.from + (p.to - p.from) * k, half = p.half(k);
    return Array.from({ length: cols + 1 }, (_, j) => {
      const u = (2 * j) / cols - 1;
      return pointAt(fit, t, at + u * half, sunk || j === 0 || j === cols ? -0.001 : lift + (p.bulge?.(k, u) ?? 0));
    });
  };
  w.grid([line(0, true), ...Array.from({ length: rows + 1 }, (_, i) => line(i / rows, false)), line(1, true)], false);
}

/** The outline of a patch, for seams and piping. */
export function outline(fit: Fit, p: PatchShape, inset = 0.1, lift = 0.0046): Vector3[] {
  const n = 26, at = p.at ?? 0;
  const side = (s: number, k: number) => pointAt(fit, p.from + (p.to - p.from) * (inset * 0.5 + (1 - inset) * k), at + s * p.half(k) * (1 - inset), lift + (p.bulge?.(k, s * (1 - inset)) ?? 0));
  return [...Array.from({ length: n + 1 }, (_, i) => side(-1, i / n)), ...Array.from({ length: n + 1 }, (_, i) => side(1, 1 - i / n))];
}

/** Dashed thread along a path. */
export function stitch(w: Sewing, path: Vector3[], closed = false, step = 0.0085): void {
  const pts = closed ? [...path, path[0]] : path;
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = a.distanceTo(b);
    if (len < 1e-6) continue;
    const dir = b.clone().sub(a).divideScalar(len);
    for (let d = carry; d < len; d += step) w.rope([a.clone().addScaledVector(dir, d), a.clone().addScaledVector(dir, d + step * 0.6)], () => 0.0008, { sides: 4 });
    carry = (carry + Math.ceil((len - carry) / step) * step) - len;
  }
}

/** A rounded block around `c`, given its three half-extent vectors (z is the one with the caps). */
export function block(w: Sewing, c: Vector3, x: Vector3, y: Vector3, z: Vector3, opts: { power?: number; taper?: number; cols?: number; open?: boolean } = {}): void {
  const { power = 5, taper = 0, cols = 28, open = false } = opts;
  const turn = x.clone().cross(y).dot(z) < 0 ? -1 : 1; // faces outwards whichever way the axes turn
  const ring = (h: number, s: number) => Array.from({ length: cols }, (_, j) => {
    const th = (turn * 2 * Math.PI * j) / cols, co = Math.cos(th), si = Math.sin(th);
    const r = Math.pow(Math.pow(Math.abs(co), power) + Math.pow(Math.abs(si), power), -1 / power) * s;
    return c.clone().addScaledVector(x, co * r).addScaledVector(y, si * r).addScaledVector(z, h);
  });
  const wide = (h: number) => 1 + taper * h;
  const rows = [ring(-1, 0.02), ring(-1, 0.7 * wide(-1)), ring(-0.985, 0.93 * wide(-1)), ring(-0.9, wide(-0.9)), ring(-0.3, wide(-0.3)), ring(0.3, wide(0.3)), ring(0.9, wide(0.9))];
  rows.push(...(open ? [ring(1, wide(1)), ring(1, 0.88 * wide(1)), ring(0.4, 0.84 * wide(0.4))] : [ring(0.985, 0.93 * wide(1)), ring(1, 0.7 * wide(1)), ring(1, 0.02)]));
  w.grid(rows);
}

/** Position, outward normal and sideways direction (towards the wearer's left) on a garment. */
export function spot(fit: Fit, t: number, theta: number, lift = 0): { p: Vector3; out: Vector3; side: Vector3; up: Vector3 } {
  const p = pointAt(fit, t, theta, lift), out = normalAt(fit, t, theta);
  out.z = 0; out.normalize();
  const up = V(0, 0, 1);
  return { p, out, side: up.clone().cross(out).normalize(), up };
}

/** A flat strap along a path, `out` pointing away from the wearer at each point. */
export function ribbon(w: Sewing, path: Vector3[], out: Vector3[], half: number, thick = 0.0028): void {
  const n = path.length, rows: Vector3[][] = [];
  const row = (i: number, s: number) => {
    const tan = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    const o = out[i].clone().addScaledVector(tan, -out[i].dot(tan)).normalize(), side = new Vector3().crossVectors(tan, o);
    return [[0, -0.1], [-1, 0], [-1, 0.7], [-0.93, 1], [0, 1.12], [0.93, 1], [1, 0.7], [1, 0]].map(([x, h]) => path[i].clone().addScaledVector(side, x * half * s).addScaledVector(o, h * thick * s));
  };
  rows.push(row(0, 0.05));
  for (let i = 0; i < n; i++) rows.push(row(i, 1));
  rows.push(row(n - 1, 0.05));
  w.grid(rows);
}

/** The garment pushed out to a second radius wherever that is larger, with a soft crease between. */
export function swell(fit: Fit, r: (t: number, theta: number) => number): Fit {
  return { ...fit, r: fit.r.map((row, i) => row.map((v, j) => { const q = Math.max(0, r(fit.t[i], (2 * Math.PI * j) / fit.angles)); return Math.pow(v ** 10 + q ** 10, 0.1); })) };
}
