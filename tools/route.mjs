// Finds a way for a cable through the inside of the robot. The CAD, posed as it stands in the
// workshop, is cut into 3 mm cells; a path costs more close to a part, much more through one and
// more again outside the shell. The result is a plausible route, not a documented one.
import { Vector3 } from 'three';

export const CELL = 0.003;
const MARGIN = 0.06;
/** Chamfer distances count 3 per cell. */
const steps = (mm) => Math.round((3 * mm) / (CELL * 1000));

export class CableSpace {
  /**
   * @param {{ body: number, points: Float64Array }[]} solids triangle corners in the common frame
   * @param {{ a: Vector3, b: Vector3, r: number }[]} open round channels that exist but are drawn closed
   */
  constructor(solids, open = []) {
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), p = new Vector3();
    for (const s of solids) for (let k = 0; k < s.points.length; k += 3) { p.fromArray(s.points, k); lo.min(p); hi.max(p); }
    this.lo = lo.addScalar(-MARGIN);
    this.n = hi.addScalar(MARGIN).sub(lo).divideScalar(CELL).ceil().toArray();
    const [nx, ny, nz] = this.n, total = nx * ny * nz;
    /** 0: free; otherwise 1 + the index of the body whose part is there. */
    this.solid = new Uint8Array(total);
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Vector3();
    for (const s of solids) for (let k = 0; k < s.points.length; k += 9) {
      a.fromArray(s.points, k); b.fromArray(s.points, k + 3).sub(a); c.fromArray(s.points, k + 6).sub(a);
      const m = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), q.copy(b).sub(c).length()) / (CELL * 0.6)));
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        const at = this.cell(q.copy(a).addScaledVector(b, i / m).addScaledVector(c, j / m));
        this.solid[at] = s.body + 1;
      }
      // Blocks are solid all the way through, not just skin.
      if (k === 0) this.fill(s);
    }
    for (const { a: from, b: to, r } of open) {
      const len = from.distanceTo(to), dir = to.clone().sub(from).divideScalar(len), m = Math.ceil(r / CELL) + 1;
      for (let t = 0; t <= len; t += CELL / 2) for (let z = -m; z <= m; z++) for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) {
        q.copy(from).addScaledVector(dir, t).add(p.set(x, y, z).multiplyScalar(CELL));
        const at = this.cell(q);
        this.point(at, p).sub(from);
        const along = p.dot(dir);
        if (along >= 0 && along <= len && p.addScaledVector(dir, -along).length() <= r) this.solid[at] = 0;
      }
    }
    // Distance to the nearest part (chamfer 3-4-5), up to 10 cells.
    const FAR = 30, d = new Uint8Array(total).fill(FAR);
    for (let i = 0; i < total; i++) if (this.solid[i]) d[i] = 0;
    const half = [];
    for (let z = -1; z <= 0; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      if (z * 9 + y * 3 + x >= 0) continue;
      half.push([x, y, z, [0, 3, 4, 5][Math.abs(x) + Math.abs(y) + Math.abs(z)]]);
    }
    const sweep = (sign) => {
      for (let w = 0; w < total; w++) {
        const i = sign > 0 ? w : total - 1 - w;
        if (!d[i]) continue;
        const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
        for (const [dx, dy, dz, cost] of half) {
          const X = x + sign * dx, Y = y + sign * dy, Z = z + sign * dz;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
          const v = d[i + sign * (dx + nx * (dy + ny * dz))] + cost;
          if (v < d[i]) d[i] = v;
        }
      }
    };
    sweep(1); sweep(-1);
    this.clear = d;
    // Outside: wherever a 32 mm ball rolling in from the edge can reach.
    const BALL = steps(16), out = new Uint8Array(total), todo = [0];
    out[0] = 1;
    const near = [1, -1, nx, -nx, nx * ny, -nx * ny];
    while (todo.length) {
      const i = todo.pop();
      for (const o of near) { const j = i + o; if (j >= 0 && j < total && !out[j] && d[j] >= BALL) { out[j] = 1; todo.push(j); } }
    }
    const R = Math.round(0.016 / CELL), ball = [];
    for (let z = -R; z <= R; z++) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y + z * z <= R * R) ball.push(x + nx * (y + ny * z));
    this.outside = out.slice();
    for (let i = 0; i < total; i++) {
      if (!out[i] || near.every((o) => out[i + o] !== 0)) continue;
      for (const o of ball) { const j = i + o; if (j >= 0 && j < total) this.outside[j] = 1; }
    }
    this.cost = new Float32Array(total);
    for (let i = 0; i < total; i++) this.cost[i] = this.solid[i] ? 40 : (d[i] < steps(4.5) ? 2.2 : d[i] < steps(8) ? 1.25 : 1) + (this.outside[i] ? 4 : 0);
  }

  /** Marks the inside of one closed part: cells with an odd number of its faces before them, seen along at least two axes. */
  fill({ body, points }) {
    const n = this.n, lo = this.lo.toArray(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < points.length; k++) { const c = (points[k] - lo[k % 3]) / CELL; min[k % 3] = Math.min(min[k % 3], c); max[k % 3] = Math.max(max[k % 3], c); }
    const from = min.map(Math.floor), size = max.map((x, i) => Math.floor(x) - from[i] + 1);
    if (Math.min(...size) < 3) return;
    const votes = new Uint8Array(size[0] * size[1] * size[2]), stride = [1, size[0], size[0] * size[1]];
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, hits = new Map();
      for (let k = 0; k < points.length; k += 9) {
        const [a, b, c] = [0, 3, 6].map((j) => [(points[k + j + u] - lo[u]) / CELL - from[u], (points[k + j + v] - lo[v]) / CELL - from[v], (points[k + j + ax] - lo[ax]) / CELL - from[ax]]);
        const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(det) < 1e-12) continue;
        // A hair off the cell centres, so columns do not run exactly along edges.
        const U = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])], V = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
        for (let j = Math.max(0, Math.ceil(V[0] - 0.5037)); j + 0.5037 <= V[1]; j++) for (let i = Math.max(0, Math.ceil(U[0] - 0.5023)); i + 0.5023 <= U[1]; i++) {
          const x = i + 0.5023, y = j + 0.5037;
          const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det, t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const key = i + size[u] * j;
          if (!hits.has(key)) hits.set(key, []);
          hits.get(key).push(a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]));
        }
      }
      for (const [key, list] of hits) {
        if (list.length % 2) continue;
        list.sort((p, q) => p - q);
        const base = (key % size[u]) * stride[u] + ((key / size[u]) | 0) * stride[v];
        for (let h = 0; h < list.length; h += 2) for (let w = Math.ceil(list[h] - 0.5); w + 0.5 <= list[h + 1]; w++) if (w >= 0 && w < size[ax]) votes[base + w * stride[ax]]++;
      }
    }
    for (let i = 0; i < votes.length; i++) {
      if (votes[i] < 2) continue;
      const x = from[0] + (i % size[0]), y = from[1] + (((i / size[0]) | 0) % size[1]), z = from[2] + ((i / (size[0] * size[1])) | 0);
      if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue;
      const at = x + n[0] * (y + n[1] * z);
      if (!this.solid[at]) this.solid[at] = body + 1;
    }
  }

  cell(p) {
    const [nx, ny] = this.n;
    return Math.floor((p.x - this.lo.x) / CELL) + nx * (Math.floor((p.y - this.lo.y) / CELL) + ny * Math.floor((p.z - this.lo.z) / CELL));
  }

  point(i, out = new Vector3()) {
    const [nx, ny] = this.n;
    return out.set((i % nx) + 0.5, (((i / nx) | 0) % ny) + 0.5, ((i / (nx * ny)) | 0) + 0.5).multiplyScalar(CELL).add(this.lo);
  }

  /** Cheapest way from a to b (A*, 26 neighbours). @returns {{ points: Vector3[], cost: number }} */
  path(a, b) {
    const [nx, ny, nz] = this.n, total = nx * ny * nz;
    this.g ??= new Float32Array(total); this.from ??= new Int32Array(total); this.stamp ??= new Uint16Array(total); this.run = (this.run ?? 0) + 1;
    const { g, from, stamp, run, cost } = this;
    const start = this.cell(a), goal = this.cell(b);
    const gx = goal % nx, gy = ((goal / nx) | 0) % ny, gz = (goal / (nx * ny)) | 0;
    const near = [];
    for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y || z) near.push([x + nx * (y + ny * z), Math.hypot(x, y, z)]);
    const h = (i) => Math.hypot((i % nx) - gx, (((i / nx) | 0) % ny) - gy, ((i / (nx * ny)) | 0) - gz);
    // Binary heap of [priority, cell].
    const pr = [], id = [];
    const push = (p, i) => { let k = pr.length; pr.push(p); id.push(i); while (k) { const q = (k - 1) >> 1; if (pr[q] <= p) break; pr[k] = pr[q]; id[k] = id[q]; k = q; } pr[k] = p; id[k] = i; };
    const pop = () => {
      const top = id[0], p = pr.pop(), i = id.pop(), n = pr.length;
      if (n) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && pr[c + 1] < pr[c]) c++; if (pr[c] >= p) break; pr[k] = pr[c]; id[k] = id[c]; k = c; } pr[k] = p; id[k] = i; }
      return top;
    };
    this.shut ??= new Uint16Array(total);
    const { shut } = this;
    g[start] = 0; stamp[start] = run; from[start] = -1;
    push(h(start), start);
    while (pr.length) {
      const i = pop();
      if (i === goal) break;
      if (shut[i] === run) continue;
      shut[i] = run;
      for (const [o, len] of near) {
        const j = i + o;
        if (j < 0 || j >= total) continue;
        const v = g[i] + len * cost[j];
        if (stamp[j] !== run || v < g[j]) { g[j] = v; stamp[j] = run; from[j] = i; push(v + h(j), j); }
      }
    }
    const points = [];
    for (let i = goal; i !== -1; i = from[i]) points.push(this.point(i));
    points.reverse();
    points[0].copy(a); points[points.length - 1].copy(b);
    return { points, cost: g[goal] };
  }

  clearance(p) { return this.clear[this.cell(p)] ?? 0; }

  /** The body whose part is closest to a point (for routes that move with the joints). */
  bodyNear(p) {
    const [nx, ny] = this.n, at = this.cell(p);
    for (let r = 0; r < 12; r++) {
      const votes = new Map();
      for (let z = -r; z <= r; z++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
        const s = this.solid[at + x + nx * (y + ny * z)];
        if (s) votes.set(s - 1, (votes.get(s - 1) ?? 0) + 1);
      }
      if (votes.size) return [...votes].sort((p, q) => q[1] - p[1])[0][0];
    }
    return null;
  }
}

/** Length of a polyline. */
export const lengthOf = (pts) => pts.slice(1).reduce((s, p, k) => s + p.distanceTo(pts[k]), 0);

/** Points at even spacing along a polyline. */
export function resample(pts, step) {
  const total = lengthOf(pts), n = Math.max(2, Math.round(total / step)), out = [pts[0].clone()];
  let k = 0, walked = 0;
  for (let i = 1; i < n; i++) {
    const want = (total * i) / n;
    while (walked + pts[k].distanceTo(pts[k + 1]) < want) { walked += pts[k].distanceTo(pts[k + 1]); k++; }
    out.push(pts[k].clone().lerp(pts[k + 1], (want - walked) / pts[k].distanceTo(pts[k + 1])));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

/**
 * Lets a grid path settle like a cable: stiff, `target` long, clear of the parts and not pushed out
 * of the robot. The first and last two points (socket and plug) stay where they are.
 */
export function settle(space, raw, target, { step = 0.005, rounds = 700 } = {}) {
  const ends = [raw[0], raw[1], raw[raw.length - 2], raw[raw.length - 1]];
  const inner = raw.slice(1, -1), stubs = ends[0].distanceTo(ends[1]) + ends[2].distanceTo(ends[3]);
  const p = resample(inner, lengthOf(inner) / Math.max(4, Math.round((target - stubs) / step)));
  p.unshift(ends[0].clone()); p.push(ends[3].clone());
  const rest = (target - stubs) / (p.length - 3), was = new Vector3(), d = new Vector3(), g = new Vector3(), q = new Vector3();
  const [nx, ny] = space.n, near = [[1, 'x'], [nx, 'y'], [nx * ny, 'z']];
  const start = p.map((x) => x.clone());
  for (let r = 0; r < rounds; r++) {
    start.forEach((x, i) => x.copy(p[i]));
    // Stiffness: every point is drawn to the line between its neighbours, and theirs.
    for (let i = 2; i < p.length - 2; i++) {
      d.copy(p[i - 1]).add(p[i + 1]).multiplyScalar(2 / 3).sub(q.copy(p[i - 2]).add(p[i + 2]).multiplyScalar(1 / 6)).sub(p[i]);
      p[i].addScaledVector(d, 0.35).addScaledVector(q.copy(start[i - 1]).add(start[i + 1]).multiplyScalar(0.5).sub(start[i]), 0.12);
      p[i].z -= 0.00004;
    }
    // Length.
    for (let it = 0; it < 6; it++) for (let i = 1; i < p.length - 2; i++) {
      d.copy(p[i + 1]).sub(p[i]);
      const len = d.length() || 1e-6, a = i === 1 ? 0 : 1, b = i + 1 === p.length - 2 ? 0 : 1;
      if (!(a + b)) continue;
      d.multiplyScalar((len - rest) / len / (a + b));
      if (a) p[i].add(d);
      if (b) p[i + 1].sub(d);
    }
    // Room: away from the parts, never into one, never out of the shell.
    for (let i = 2; i < p.length - 2; i++) {
      was.copy(start[i]);
      const at = space.cell(p[i]), c = space.clear[at];
      if (c < steps(6)) {
        g.set(0, 0, 0);
        for (const [o, k] of near) g[k] = space.clear[at + o] - space.clear[at - o];
        if (g.lengthSq()) p[i].addScaledVector(g.normalize(), c < steps(4) ? 0.0008 : 0.0003);
      }
      const move = p[i].distanceTo(was);
      if (move > 0.002) p[i].lerpVectors(was, p[i], 0.002 / move);
      const from = space.cell(was), to = space.cell(p[i]);
      if ((space.solid[to] && !space.solid[from]) || (space.outside[to] && !space.outside[from])) p[i].copy(was);
    }
  }
  return p;
}

/** Ramer-Douglas-Peucker: the fewest points that stay within `tolerance` of the line. */
export function simplify(pts, tolerance) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1], ab = b.clone().sub(a), l2 = ab.lengthSq();
  let worst = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const t = l2 ? Math.max(0, Math.min(1, pts[i].clone().sub(a).dot(ab) / l2)) : 0;
    const d = pts[i].distanceTo(a.clone().addScaledVector(ab, t));
    if (d > worst) { worst = d; at = i; }
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(pts.slice(at), tolerance)];
}
