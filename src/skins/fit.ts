// Fitting clothes to the CAD. A garment is a tube around an axis through a robot body: at each
// level along the axis its cross-section is the convex hull of the body's own surface there
// (cloth spans hollows, it does not follow them), plus some ease, then smoothed outwards only,
// so the cloth never cuts into the part it covers. Pure geometry: no renderer, no DOM.
import { Vector3 } from 'three';

export interface Frame {
  origin: Vector3;
  /** Along the garment. */
  u: Vector3;
  /** Angle zero (the front, for upright garments). */
  a: Vector3;
  /** Angle 90 degrees: u x a. */
  b: Vector3;
}

export interface Fit {
  frame: Frame;
  angles: number;
  /** Position of each ring along the axis, ascending. */
  t: number[];
  /** Radius per ring and angle. */
  r: Float32Array[];
}

export function frame(origin: [number, number, number], u: [number, number, number] = [0, 0, 1], a: [number, number, number] = [1, 0, 0]): Frame {
  const uu = new Vector3(...u).normalize();
  const aa = new Vector3(...a);
  aa.addScaledVector(uu, -aa.dot(uu)).normalize();
  return { origin: new Vector3(...origin), u: uu, a: aa, b: new Vector3().crossVectors(uu, aa) };
}

const WAYS = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);

/**
 * Drops the points that cannot be on the outline: those inside the polygon through the farthest
 * points in sixteen directions. The hull stays the same, and there is far less to sort.
 */
function rim(points: number[]): number[] {
  const far = new Float64Array(16).fill(-Infinity), at = new Int32Array(16);
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1];
    for (let k = 0; k < 16; k++) { const d = x * WAYS[k][0] + y * WAYS[k][1]; if (d > far[k]) { far[k] = d; at[k] = i; } }
  }
  const corners = [...at].filter((i, k) => i !== at[(k + 15) % 16]), edges = corners.length;
  if (edges < 3) return points;
  const x0 = corners.map((i) => points[i]), y0 = corners.map((i) => points[i + 1]);
  const ex = x0.map((x, k) => x0[(k + 1) % edges] - x), ey = y0.map((y, k) => y0[(k + 1) % edges] - y);
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1];
    let k = 0;
    while (k < edges && ex[k] * (y - y0[k]) - ey[k] * (x - x0[k]) > 1e-9) k++;
    if (k < edges) out.push(x, y);
  }
  return out;
}

/** Counter-clockwise convex hull of 2D points (monotone chain), flat [x, y, ...] in and out. */
export function hull2(all: number[]): number[] {
  const points = rim(all), n = points.length / 2;
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => points[2 * i] - points[2 * j] || points[2 * i + 1] - points[2 * j + 1]);
  const cross = (o: number, p: number, q: number) =>
    (points[2 * p] - points[2 * o]) * (points[2 * q + 1] - points[2 * o + 1]) - (points[2 * p + 1] - points[2 * o + 1]) * (points[2 * q] - points[2 * o]);
  const half = (seq: number[]) => {
    const out: number[] = [];
    for (const i of seq) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], i) <= 0) out.pop();
      out.push(i);
    }
    out.pop();
    return out;
  };
  return [...half(order), ...half([...order].reverse())].flatMap((i) => [points[2 * i], points[2 * i + 1]]);
}

/** Distance from the origin (inside the hull) to the hull's edge in direction (c, s). */
function hullRadius(hull: number[], c: number, s: number): number {
  let best = Infinity;
  const n = hull.length;
  for (let i = 0; i < n; i += 2) {
    const x0 = hull[i], y0 = hull[i + 1], x1 = hull[(i + 2) % n], y1 = hull[(i + 3) % n];
    const nx = y1 - y0, ny = x0 - x1; // outward for a counter-clockwise hull
    const along = nx * c + ny * s;
    if (along > 1e-12) best = Math.min(best, (nx * x0 + ny * y0) / along);
  }
  return best;
}

export interface FitOptions { from: number; to: number; step?: number; angles?: number; ease?: number; smooth?: number }

/** Fits a tube around `points` (flat xyz, body frame) between two positions along the axis. */
export function fitTube(points: ArrayLike<number>, f: Frame, opts: FitOptions): Fit {
  const { from, to, angles = 48, ease = 0.006, smooth = 3 } = opts;
  const rows = Math.max(2, Math.round((to - from) / (opts.step ?? 0.01)) + 1);
  const step = (to - from) / (rows - 1);
  // Every ring sees the surface up to its neighbours, so the straight cloth between two rings
  // also clears whatever lies between them.
  const slabs: number[][] = Array.from({ length: rows }, () => {
    const seed: number[] = [];
    for (let k = 0; k < 8; k++) seed.push(0.012 * Math.cos((k * Math.PI) / 4), 0.012 * Math.sin((k * Math.PI) / 4));
    return seed;
  });
  const o = f.origin;
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - o.x, y = points[i + 1] - o.y, z = points[i + 2] - o.z;
    const row = (x * f.u.x + y * f.u.y + z * f.u.z - from) / step;
    if (row < -1 || row > rows) continue;
    const pa = x * f.a.x + y * f.a.y + z * f.a.z, pb = x * f.b.x + y * f.b.y + z * f.b.z;
    const lo = Math.floor(row);
    if (lo >= 0 && lo < rows) slabs[lo].push(pa, pb);
    if (lo + 1 >= 0 && lo + 1 < rows) slabs[lo + 1].push(pa, pb);
  }
  let r = slabs.map((pts) => {
    const hull = hull2(pts);
    return Float32Array.from({ length: angles }, (_, k) => hullRadius(hull, Math.cos((2 * Math.PI * k) / angles), Math.sin((2 * Math.PI * k) / angles)) + ease);
  });
  for (let pass = 0; pass < smooth; pass++) {
    r = r.map((row, i) => row.map((v, k) => {
      const up = r[Math.min(rows - 1, i + 1)][k], down = r[Math.max(0, i - 1)][k];
      return Math.max(v, (up + down + row[(k + 1) % angles] + row[(k + angles - 1) % angles] + 2 * v) / 6);
    }));
  }
  return { frame: f, angles, t: Array.from({ length: rows }, (_, i) => from + i * step), r };
}

export interface Stop { t: number; front: number; back: number; side: number }

/** A free-standing shape (coat skirt, tree tier): rounded cross-sections between given stops. */
export function shapeTube(f: Frame, stops: Stop[], opts: { rows?: number; angles?: number; power?: number } = {}): Fit {
  const { rows = 14, angles = 48, power = 2.25 } = opts;
  const s = [...stops].sort((p, q) => p.t - q.t);
  const t = Array.from({ length: rows }, (_, i) => s[0].t + ((s[s.length - 1].t - s[0].t) * i) / (rows - 1));
  const at = (key: 'front' | 'back' | 'side', v: number) => {
    let i = 0;
    while (i < s.length - 2 && v > s[i + 1].t) i++;
    const k = Math.min(1, Math.max(0, (v - s[i].t) / (s[i + 1].t - s[i].t)));
    const e = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
    return s[i][key] + (s[i + 1][key] - s[i][key]) * e;
  };
  const r = t.map((v) => Float32Array.from({ length: angles }, (_, k) => {
    const th = (2 * Math.PI * k) / angles, c = Math.cos(th), d = Math.sin(th);
    const x = Math.abs(c) / at(c > 0 ? 'front' : 'back', v), y = Math.abs(d) / at('side', v);
    return Math.pow(Math.pow(x, power) + Math.pow(y, power), -1 / power);
  }));
  return { frame: f, angles, t, r };
}

/** Radius at any position and angle (radians), interpolated between rings. */
export function radiusAt(fit: Fit, t: number, theta: number): number {
  const rows = fit.t.length;
  const v = Math.min(rows - 1, Math.max(0, ((t - fit.t[0]) / (fit.t[rows - 1] - fit.t[0])) * (rows - 1)));
  const i = Math.min(rows - 2, Math.floor(v)), kv = v - i;
  const w = ((((theta / (2 * Math.PI)) % 1) + 1) % 1) * fit.angles;
  const j = Math.floor(w) % fit.angles, j1 = (j + 1) % fit.angles, kw = w - Math.floor(w);
  const a = fit.r[i][j] * (1 - kw) + fit.r[i][j1] * kw, b = fit.r[i + 1][j] * (1 - kw) + fit.r[i + 1][j1] * kw;
  return a * (1 - kv) + b * kv;
}

/** A point on the garment, lifted off it by `lift`. */
export function pointAt(fit: Fit, t: number, theta: number, lift = 0, out = new Vector3()): Vector3 {
  const f = fit.frame, r = radiusAt(fit, t, theta) + lift;
  return out.copy(f.origin).addScaledVector(f.u, t).addScaledVector(f.a, Math.cos(theta) * r).addScaledVector(f.b, Math.sin(theta) * r);
}

/** Outward surface normal of the garment (finite differences). */
export function normalAt(fit: Fit, t: number, theta: number): Vector3 {
  const dt = 0.004, da = 0.05;
  const across = pointAt(fit, t, theta + da).sub(pointAt(fit, t, theta - da));
  const along = pointAt(fit, t + dt, theta).sub(pointAt(fit, t - dt, theta));
  if (along.lengthSq() < 1e-12) along.copy(fit.frame.u);
  return across.cross(along).normalize();
}
