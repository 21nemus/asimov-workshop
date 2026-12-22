// How a part rests on a table: the side it can stand on without tipping over, turned so that it
// fills the smallest rectangle. Used to lay the kit out (tools/build-kit.mjs).
//
// Sheet frame: x to the right, y up from the table, z towards the person looking at it.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

const cross2 = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Convex outline of 2D points, anticlockwise. */
function outline(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cross2(h.at(-2), h.at(-1), q) <= 1e-12) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}

/** Two directions that span the plane across `n`. */
function across(n) {
  const u = new Vector3(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize();
  return [u, new Vector3().crossVectors(n, u)];
}

/** Where a part made of sheet of even thickness would balance: the centroid of its surface. */
function balance(points) {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), mid = new Vector3();
  const surface = new Vector3();
  let area = 0;
  for (let i = 0; i < points.length; i += 9) {
    a.fromArray(points, i); b.fromArray(points, i + 3); c.fromArray(points, i + 6);
    mid.copy(a).add(b).add(c).divideScalar(3);
    const s = n.copy(b).sub(a).cross(c.clone().sub(a)).length() / 2;
    surface.addScaledVector(mid, s);
    area += s;
  }
  return surface.divideScalar(area);
}

/**
 * @param {Float64Array} points triangle corners (x, y, z ...) in the body frame
 * @param {{ up?: [number, number, number], long?: [number, number, number] }} opts
 *   `up`: body direction that should point away from the viewer when there is a choice.
 *   `long`: body axis that has to lie level (a bolt never stands on its head).
 * @returns {{ turn: number[], size: number[] }} body-to-sheet rotation (x, y, z, w) and the
 *   part's width, height and depth on the sheet
 */
export function layFlat(points, opts = {}) {
  const corners = [];
  const seen = new Set();
  for (let i = 0; i < points.length; i += 3) {
    const key = `${Math.round(points[i] * 2e4)},${Math.round(points[i + 1] * 2e4)},${Math.round(points[i + 2] * 2e4)}`;
    if (!seen.has(key)) { seen.add(key); corners.push(new Vector3(points[i], points[i + 1], points[i + 2])); }
  }
  const mass = balance(points);
  const hull = new ConvexHull().setFromPoints(corners);
  // Hull triangles in one plane belong to one side of the part.
  const sides = [];
  for (const f of hull.faces) {
    if (!(f.area > 0)) continue;
    const s = sides.find((x) => x.n.dot(f.normal) > 0.9995 && Math.abs(x.d - f.constant) < 4e-4);
    const ends = []; let e = f.edge;
    do { ends.push(e.head().point); e = e.next; } while (e !== f.edge);
    if (s) { s.area += f.area; s.points.push(...ends); } else sides.push({ n: f.normal.clone(), d: f.constant, area: f.area, points: ends });
  }
  let best = null;
  const long = opts.long && new Vector3(...opts.long);
  for (const s of sides) {
    const down = s.n;
    if (long && Math.abs(down.dot(long)) > 0.4) continue;
    const [u, v] = across(down);
    let lo = Infinity, hi = -Infinity;
    for (const c of corners) { const t = c.dot(down); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const rise = hi - mass.dot(down);
    // Stable only if the centre of mass stands over the side it rests on (a bolt may roll).
    const ring = outline(s.points.map((p) => [p.dot(u), p.dot(v)]));
    if (ring.length < 3) continue;
    const m = [mass.dot(u), mass.dot(v)];
    const margin = Math.min(...ring.map((p, k) => { const q = ring[(k + 1) % ring.length]; return cross2(p, q, m) / Math.hypot(q[0] - p[0], q[1] - p[1]); }));
    if (margin < (long ? -1e-3 : 3e-4)) continue;
    // Lowest centre of mass wins; between two flat sides, the closed one faces up.
    const score = (hi - lo) + 0.25 * rise - 0.002 * Math.sign(rise - (hi - lo) / 2);
    if (!best || score < best.score) best = { score, down, height: hi - lo };
  }
  if (!best) throw new Error('no side to rest on');
  // Turn it on the table: the smallest rectangle around its outline.
  const [u, v] = across(best.down);
  const ring = outline(corners.map((c) => [c.dot(u), c.dot(v)]));
  let rect = null;
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const w = ring.map(([x, y]) => x * Math.cos(a) + y * Math.sin(a)), h = ring.map(([x, y]) => -x * Math.sin(a) + y * Math.cos(a));
    const size = [Math.max(...w) - Math.min(...w), Math.max(...h) - Math.min(...h)];
    if (!rect || size[0] * size[1] < rect.area - 1e-9) rect = { a, area: size[0] * size[1], size };
  });
  const wide = rect.size[0] >= rect.size[1];
  const dir = (a) => u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
  // Long side along x, then the half turn that keeps the robot's "up" pointing away.
  const up = new Vector3(...(opts.up ?? [0, 0, 1]));
  const y = best.down.clone().negate();
  const candidates = [0, 1].map((half) => {
    const x = dir(rect.a + (wide ? 0 : Math.PI / 2) + half * Math.PI);
    const z = new Vector3().crossVectors(x, y);
    return { x, z, score: -up.dot(z) + 0.3 * up.dot(x) };
  }).sort((a, b) => b.score - a.score)[0];
  // Rows are the sheet axes in the body frame, so the matrix takes body vectors to the sheet.
  const m = new Matrix4().makeBasis(candidates.x, y, candidates.z).transpose();
  const turn = new Quaternion().setFromRotationMatrix(m);
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const c of corners) { const t = c.clone().applyQuaternion(turn); lo.min(t); hi.max(t); }
  return { turn: turn.toArray(), size: hi.clone().sub(lo).toArray(), centre: hi.add(lo).multiplyScalar(0.5).toArray() };
}
