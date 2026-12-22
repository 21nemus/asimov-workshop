// Finds the two XT30 (2+2) sockets of an ENCOS actuator on its CAD mesh by probing it with rays.
// Planetary types carry them on the side near the back, opposite each other; harmonic types carry
// both in one window of the back face, one nearer the centre. Body frame, metres.
import { Vector3 } from 'three';

/** Nearest hit of a ray on a triangle soup (distance along `d`), or Infinity. */
function cast(tris, o, d) {
  let best = Infinity;
  for (const t of tris) {
    // Moller-Trumbore, both sides.
    const px = d.y * t.e2.z - d.z * t.e2.y, py = d.z * t.e2.x - d.x * t.e2.z, pz = d.x * t.e2.y - d.y * t.e2.x;
    const det = t.e1.x * px + t.e1.y * py + t.e1.z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const sx = o.x - t.a.x, sy = o.y - t.a.y, sz = o.z - t.a.z;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * t.e1.z - sz * t.e1.y, qy = sz * t.e1.x - sx * t.e1.z, qz = sx * t.e1.y - sy * t.e1.x;
    const v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const s = (t.e2.x * qx + t.e2.y * qy + t.e2.z * qz) / det;
    if (s > 0 && s < best) best = s;
  }
  return best;
}

/** Connected groups of true cells in a w x h grid (`wrap`: the first axis is an angle). */
function groups(cell, w, h, wrap) {
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !cell[s]) continue;
    const list = [], todo = [s];
    seen[s] = 1;
    while (todo.length) {
      const c = todo.pop();
      list.push(c);
      const i = c % w, j = (c / w) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = wrap ? (i + di + w) % w : i + di, b = j + dj;
        if (a < 0 || a >= w || b < 0 || b >= h) continue;
        const n = b * w + a;
        if (cell[n] && !seen[n]) { seen[n] = 1; todo.push(n); }
      }
    }
    out.push(list);
  }
  return out;
}

/** The drawn part may be turned a few degrees from its joint: the direction most of its surface faces or runs along. */
function trueAxis(points, axis) {
  const faces = [];
  for (let k = 0; k < points.length; k += 9) {
    const [a, b, c] = [0, 3, 6].map((j) => new Vector3().fromArray(points, k + j));
    const n = b.sub(a).cross(c.sub(a)), area = n.length();
    if (area > 1e-9) faces.push([n.divideScalar(area), area]);
  }
  const u = new Vector3().setComponent(axis.toArray().map(Math.abs).reduce((m, x, k, l) => (x < l[m] ? k : m), 0), 1).cross(axis).normalize(), v = axis.clone().cross(u);
  const fit = (d) => faces.reduce((s, [n, area]) => { const c = Math.abs(n.dot(d)); return s + (c > 0.9995 || c < 0.02 ? area : 0); }, 0);
  let best = { d: axis, score: fit(axis) * 1.02 };
  for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) {
    const d = axis.clone().addScaledVector(u, Math.tan(i * 0.00873)).addScaledVector(v, Math.tan(j * 0.00873)).normalize(), score = fit(d);
    if (score > best.score) best = { d, score };
  }
  return best.d;
}

/**
 * @param points triangle corners of the actuator (loadCad().points(i))
 * @param model  ENCOS model name
 * @param axis   direction of the actuator's axis (its joint's axis in the same frame)
 * @returns two sockets `{ at, out, wide }`: mouth of the socket, the direction the plug leaves in
 *          and the socket's long side.
 *          Harmonic types: [0] is the one nearer the centre hole; `hole` and `front` are the back
 *          and front mouths of the hollow shaft. `axis` points out of the back face.
 */
export function actuatorPorts(points, model, axis) {
  axis = trueAxis(points, axis.clone().normalize());
  const u = new Vector3().setComponent(axis.toArray().map(Math.abs).reduce((m, x, k, l) => (x < l[m] ? k : m), 0), 1).cross(axis).normalize(), v = axis.clone().cross(u);
  const tris = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < points.length; k += 9) {
    const t = [0, 3, 6].map((j) => new Vector3().fromArray(points, k + j));
    for (const p of t) [u, v, axis].forEach((d, j) => { const x = p.dot(d); lo[j] = Math.min(lo[j], x); hi[j] = Math.max(hi[j], x); });
    tris.push({ a: t[0], e1: t[1].sub(t[0]), e2: t[2].sub(t[0]) });
  }
  const mid = lo.map((x, j) => (x + hi[j]) / 2), L = (hi[2] - lo[2]) / 2, R = Math.min(hi[0] - lo[0], hi[1] - lo[1]) / 2;
  const centre = new Vector3().addScaledVector(u, mid[0]).addScaledVector(v, mid[1]).addScaledVector(axis, mid[2]);
  // The back is the end with the larger flat face (the output flange is stepped and drilled).
  const face = (sign) => {
    const N = 61, step = (2 * R) / (N - 1), depth = new Float64Array(N * N).fill(NaN);
    const d = axis.clone().multiplyScalar(-sign);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -R + i * step, y = -R + j * step;
      if (Math.hypot(x, y) > R * 0.97) continue;
      depth[j * N + i] = cast(tris, centre.clone().addScaledVector(u, x).addScaledVector(v, y).addScaledVector(axis, sign * (L + 0.02)), d) - 0.02;
    }
    return { sign, N, step, depth, flat: depth.reduce((n, z) => n + (z < 0.0012 ? 1 : 0), 0) };
  };
  const [back] = [face(1), face(-1)].sort((p, q) => q.flat - p.flat);
  const outward = axis.clone().multiplyScalar(back.sign);
  if (/-H\d/.test(model)) {
    const { N, step, depth } = back;
    // The socket window: 14 x 11 mm, off centre; the shaft hole sits in the middle.
    const found = groups(Uint8Array.from(depth, (z) => (z > 0.0015 ? 1 : 0)), N, N, false).map((g) => {
      const xs = g.map((c) => -R + (c % N) * step), ys = g.map((c) => -R + ((c / N) | 0) * step);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
      return { n: g.length, x, y, r: Math.hypot(x, y) };
    }).filter((g) => g.r > R * 0.4 && g.r < R * 0.85 && g.n * step * step > 5e-5).sort((p, q) => q.n - p.n);
    if (!found.length) throw new Error(`${model}: no socket window on the back face`);
    const g = found[0], along = new Vector3().addScaledVector(u, g.x / g.r).addScaledVector(v, g.y / g.r);
    const hole = centre.clone().addScaledVector(outward, L), pitch = 0.0053;
    return { type: 'face', axis: outward, hole, front: centre.clone().addScaledVector(outward, -L), ports: [-1, 1].map((s) => ({ at: hole.clone().addScaledVector(along, g.r + (s * pitch) / 2), out: outward.clone(), wide: along.clone().cross(outward) })) };
  }
  // On the barrel: two 14 x 6 mm windows opposite each other, their middle 4 to 8 mm from the back.
  const A = 240, H = 16, dh = 0.001, deep = new Float64Array(A * H), radius = [];
  for (let j = 0; j < H; j++) {
    const base = centre.clone().addScaledVector(outward, L - (j + 0.5) * dh);
    const ring = Array.from({ length: A }, (_, i) => {
      const a = (i / A) * 2 * Math.PI, r = new Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a));
      return R + 0.03 - cast(tris, base.clone().addScaledVector(r, R + 0.03), r.negate());
    });
    radius.push([...ring].sort((p, q) => p - q)[Math.floor(A * 0.7)]);
    ring.forEach((r, i) => { deep[j * A + i] = Math.min(0.003, Math.max(0, radius[j] - r - 0.0008)); });
  }
  let best = { score: 0 };
  for (let j = 3; j < H - 3; j++) for (let i = 0; i < A / 2; i++) {
    let score = 0;
    const half = Math.round(((0.007 / radius[j]) * A) / (2 * Math.PI));
    for (let dj = -3; dj < 3; dj++) for (let di = -half; di <= half; di++) for (const o of [0, A / 2]) score += deep[(j + dj) * A + ((i + di + o + A) % A)];
    if (score > best.score) best = { score, i, j };
  }
  const sum = deep.reduce((n, z) => n + z, 0);
  return {
    type: 'side', share: best.score / sum, axis: outward,
    ports: [0, 1].map((k) => {
      const a = (best.i / A) * 2 * Math.PI + k * Math.PI, out = new Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a));
      return { at: centre.clone().addScaledVector(outward, L - best.j * dh).addScaledVector(out, radius[best.j]), out, wide: outward.clone().cross(out) };
    }),
  };
}
