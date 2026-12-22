// Sewing kit: one growable mesh that all of a skin's cloth, fur and trimmings are stitched into,
// so a skin costs a handful of draw calls. Everything is a grid of points with smooth normals.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { normalAt, pointAt, type Fit } from './fit.ts';

export type Rand = () => number;
export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Sewing {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private sway: number[] = [];
  private readonly even: boolean;

  /** `even`: a woven pattern runs straight down the garment instead of following its girth. */
  constructor(opts: { even?: boolean } = {}) { this.even = opts.even ?? false; }

  get empty(): boolean { return this.idx.length === 0; }

  /** Rows of points; columns wrap around when `wrap` is set. `sway` weights a row's free motion. */
  grid(rows: Vector3[][], wrap = true, sway?: (row: number) => number): void {
    const R = rows.length, C = rows[0].length, cols = wrap ? C + 1 : C;
    const n: Vector3[] = Array.from({ length: R * C }, () => new Vector3());
    const e1 = new Vector3(), e2 = new Vector3(), fn = new Vector3();
    const face = (i: number, j: number, k: number) => {
      const p = rows[(i / C) | 0][i % C], q = rows[(j / C) | 0][j % C], s = rows[(k / C) | 0][k % C];
      fn.crossVectors(e1.subVectors(q, p), e2.subVectors(s, p));
      n[i].add(fn); n[j].add(fn); n[k].add(fn);
    };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < (wrap ? C : C - 1); j++) {
      const a = i * C + j, b = i * C + ((j + 1) % C), c = a + C, d = b + C;
      face(a, b, c); face(b, d, c);
    }
    const base = this.pos.length / 3;
    // One width for all rows, in half repeats, so the pattern also meets itself at the seam.
    let girth = 0;
    if (this.even) {
      for (const row of rows) for (let j = 1; j < cols; j++) girth = Math.max(girth, 0) + row[j % C].distanceTo(row[j - 1]) / R;
      girth = Math.max(0.5, Math.round(girth * 20) / 2) / 10;
    }
    let v = 0;
    for (let i = 0; i < R; i++) {
      if (i > 0) v += rows[i][0].distanceTo(rows[i - 1][0]);
      let u = 0;
      const w = sway?.(i) ?? 0;
      for (let j = 0; j < cols; j++) {
        const p = rows[i][j % C];
        if (j > 0) u += p.distanceTo(rows[i][j - 1]);
        const m = fn.copy(n[i * C + (j % C)]);
        if (m.lengthSq() < 1e-20) m.set(0, 0, 1);
        m.normalize();
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(m.x, m.y, m.z);
        this.uv.push((this.even ? (girth * j) / (cols - 1) : u) * 10, v * 10); // one texture repeat every 10 cm
        this.sway.push(w);
      }
    }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = base + i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      this.idx.push(a, b, c, b, d, c);
    }
  }

  /** The cloth of a fitted tube, with a turned-in edge (or a closed cap) at each end. */
  cloth(fit: Fit, opts: { fold?: (t: number, theta: number) => number; start?: 'edge' | 'cap'; end?: 'edge' | 'cap'; from?: number; to?: number } = {}): void {
    const { start = 'edge', end = 'edge' } = opts;
    const f = fit.frame, C = fit.angles;
    const ring = (t: number, scale: number, inset: number, along: number) => Array.from({ length: C }, (_, k) => {
      const th = (2 * Math.PI * k) / C;
      const p = pointAt(fit, t, th, opts.fold?.(t, th) ?? 0);
      const centre = f.origin.clone().addScaledVector(f.u, t);
      const d = p.sub(centre), len = d.length();
      return centre.addScaledVector(d.divideScalar(len || 1), Math.max(0, len * scale - inset)).addScaledVector(f.u, along);
    });
    const ts = fit.t.filter((t) => t >= (opts.from ?? -Infinity) - 1e-9 && t <= (opts.to ?? Infinity) + 1e-9);
    const t0 = ts[0], t1 = ts[ts.length - 1];
    const rows: Vector3[][] = [];
    if (start === 'cap') rows.push(ring(t0, 0.02, 0, -0.026), ring(t0, 0.34, 0, -0.0245), ring(t0, 0.62, 0, -0.0205), ring(t0, 0.83, 0, -0.0135), ring(t0, 0.95, 0, -0.006));
    else rows.push(ring(t0, 0.7, 0, 0.004), ring(t0, 1, 0.006, 0), ring(t0, 1, 0.003, -0.002));
    for (const t of ts) rows.push(ring(t, 1, 0, 0));
    if (end === 'cap') rows.push(ring(t1, 0.95, 0, 0.006), ring(t1, 0.83, 0, 0.0135), ring(t1, 0.62, 0, 0.0205), ring(t1, 0.34, 0, 0.0245), ring(t1, 0.02, 0, 0.026));
    else rows.push(ring(t1, 1, 0.003, 0.002), ring(t1, 1, 0.006, 0), ring(t1, 0.7, 0, -0.004));
    this.grid(rows);
  }

  /** A round bar along a path. Radius may vary along it; ends close to a point. */
  rope(path: Vector3[], radius: (k: number) => number, opts: { sides?: number; closed?: boolean; sway?: (k: number) => number } = {}): void {
    const { sides = 8, closed = false } = opts;
    const n = path.length;
    const rows: Vector3[][] = [];
    let ref = new Vector3(0, 0, 1);
    const count = closed ? n + 1 : n;
    for (let i = 0; i < count; i++) {
      const p = path[i % n];
      const prev = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], next = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const tan = next.clone().sub(prev).normalize();
      if (i === 0 && Math.abs(tan.dot(ref)) > 0.9) ref = new Vector3(1, 0, 0);
      const side = ref.clone().addScaledVector(tan, -ref.dot(tan)).normalize();
      ref = side;
      const up = new Vector3().crossVectors(tan, side);
      const rad = radius(i / (count - 1));
      rows.push(Array.from({ length: sides }, (_, k) => {
        const th = (2 * Math.PI * k) / sides;
        return p.clone().addScaledVector(side, Math.cos(th) * rad).addScaledVector(up, Math.sin(th) * rad);
      }));
    }
    this.grid(rows, true, opts.sway ? (i) => opts.sway!(i / (count - 1)) : undefined);
  }

  /** An ellipsoid with half-axes along the given directions. */
  ball(c: Vector3, rx: number, ry = rx, rz = rx, opts: { rows?: number; cols?: number; bump?: (d: Vector3) => number } = {}): void {
    const { rows = 9, cols = 14 } = opts;
    this.grid(Array.from({ length: rows }, (_, i) => {
      const phi = -Math.PI / 2 + (Math.PI * (i + 0.02)) / (rows - 1 + 0.04);
      return Array.from({ length: cols }, (_, k) => {
        const th = (2 * Math.PI * k) / cols;
        const d = new Vector3(Math.cos(phi) * Math.cos(th), Math.cos(phi) * Math.sin(th), Math.sin(phi));
        const s = 1 + (opts.bump?.(d) ?? 0);
        return new Vector3(c.x + d.x * rx * s, c.y + d.y * ry * s, c.z + d.z * rz * s);
      });
    }));
  }

  /** A box with its faces along the axes, slightly rounded by shading only. */
  box(lo: [number, number, number], hi: [number, number, number]): void {
    const c = (x: number, y: number, z: number) => new Vector3(x ? hi[0] : lo[0], y ? hi[1] : lo[1], z ? hi[2] : lo[2]);
    const quad = (p: Vector3, q: Vector3, r: Vector3, s: Vector3) => this.grid([[p, q], [r, s]], false);
    quad(c(1, 0, 0), c(1, 1, 0), c(1, 0, 1), c(1, 1, 1));
    quad(c(0, 1, 0), c(0, 0, 0), c(0, 1, 1), c(0, 0, 1));
    quad(c(1, 1, 0), c(0, 1, 0), c(1, 1, 1), c(0, 1, 1));
    quad(c(0, 0, 0), c(1, 0, 0), c(0, 0, 1), c(1, 0, 1));
    quad(c(0, 0, 1), c(1, 0, 1), c(0, 1, 1), c(1, 1, 1));
    quad(c(0, 1, 0), c(1, 1, 0), c(0, 0, 0), c(1, 0, 0));
  }

  /**
   * One hair: a thin blade that bends sideways. Both faces carry the direction it stands in as
   * their normal, so thousands of them shade as one soft pile instead of as separate chips.
   */
  hair(p: Vector3, dir: Vector3, len: number, width: number, rand: Rand): void {
    const side = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(dir).normalize().multiplyScalar(width);
    const bend = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(len * 0.9);
    const base = this.pos.length / 3;
    const put = (at: number, w: number) => {
      this.pos.push(p.x + dir.x * len * at + bend.x * at * at + side.x * w, p.y + dir.y * len * at + bend.y * at * at + side.y * w, p.z + dir.z * len * at + bend.z * at * at + side.z * w);
      this.nor.push(dir.x, dir.y, dir.z);
      this.uv.push(0, 0);
      this.sway.push(0);
    };
    put(0, -1); put(0, 1); put(0.55, -0.7); put(0.55, 0.7); put(1, 0);
    for (const [a, b, c] of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) this.idx.push(base + a, base + b, base + c, base + a, base + c, base + b);
  }

  /** A fluffy trim along a path: a soft core with short hairs standing out all around it. */
  fur(path: Vector3[], outward: Vector3[], radius: number, rand: Rand, opts: { closed?: boolean; hairs?: number } = {}): void {
    const closed = opts.closed ?? true;
    this.rope(path, (k) => radius * (0.8 + 0.06 * Math.sin(k * 97) + 0.04 * Math.sin(k * 211)), { closed, sides: 10 });
    const n = path.length;
    let length = 0;
    for (let i = 1; i < n; i++) length += path[i].distanceTo(path[i - 1]);
    const count = Math.round(length * (opts.hairs ?? 6200));
    for (let c = 0; c < count; c++) {
      const v = rand() * (closed ? n : n - 1.001), i = Math.floor(v), k = v - i;
      const p = path[i % n].clone().lerp(path[(i + 1) % n], k);
      const out = outward[i % n].clone().lerp(outward[(i + 1) % n], k).normalize();
      const tan = path[(i + 1) % n].clone().sub(path[i % n]).normalize();
      const across = new Vector3().crossVectors(tan, out);
      const th = (rand() - 0.5) * Math.PI * 1.35;
      const dir = out.multiplyScalar(Math.cos(th)).addScaledVector(across, Math.sin(th)).normalize();
      const root = p.addScaledVector(dir, radius * 0.72);
      dir.addScaledVector(tan, (rand() - 0.5) * 0.9).normalize();
      this.hair(root, dir, radius * (0.4 + rand() * 0.42), radius * 0.066, rand);
    }
  }

  /** Fur around a garment at one level. */
  furRing(fit: Fit, t: number, radius: number, rand: Rand, opts: { lift?: number; tilt?: (theta: number) => number; hairs?: number } = {}): void {
    const n = 40;
    const path: Vector3[] = [], out: Vector3[] = [];
    for (let k = 0; k < n; k++) {
      const th = (2 * Math.PI * k) / n, tt = t + (opts.tilt?.(th) ?? 0);
      path.push(pointAt(fit, tt, th, opts.lift ?? radius * 0.25));
      out.push(normalAt(fit, tt, th));
    }
    this.fur(path, out, radius, rand, { hairs: opts.hairs });
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('sway', new Float32BufferAttribute(this.sway, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
