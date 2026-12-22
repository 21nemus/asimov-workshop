// What a cable looks like: a twisted bundle of its real wires along a line, and the connectors at
// its ends. Shared by the cables on the robot and the ones laid out with the kit.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Quaternion, Vector3 } from 'three';

export const RED = 0xc9251d, BLACK = 0x17181a, WHITE = 0xe9e7e1, BLUE = 0x2f73c9, YELLOW = 0xe3b23c, ORANGE = 0xe07b1a;

/** Cross-sections: round strands [x, y, radius, colour] in mm, in the order they are met going round. */
export type Strand = [number, number, number, number];
/** Connector housings: width, thickness, length in mm, colour. */
export type Plug = [number, number, number, number];

/** The four wires of an actuator cable: two thick for power, two thin for data. */
export const ACTUATOR: Strand[] = [[1.7, 0, 1.7, BLACK], [0, 2.1, 0.95, WHITE], [-1.7, 0, 1.7, RED], [0, -2.1, 0.95, BLACK]];
const RIBBON: Strand[] = [[1.8, 0, 0.8, WHITE], [0.6, 0, 0.8, WHITE], [-0.6, 0, 0.8, WHITE], [-1.8, 0, 0.8, WHITE]];
export const SECTIONS: Record<string, Strand[]> = {
  actuator: ACTUATOR,
  ethernet: [[0, 0, 2.9, BLUE]],
  'head-power': [[1.6, 0, 1.6, BLACK], [-1.6, 0, 1.6, RED]],
  battery: [[2.3, 0, 2.3, BLACK], [-2.3, 0, 2.3, RED]],
  speaker: [[0.9, 0, 0.9, WHITE], [-0.9, 0, 0.9, WHITE]],
  hat: RIBBON,
  'usb-c': [[0, 0, 1.9, BLACK]],
  camera: [[0, 0, 1.6, BLACK]],
  fan: [[0.8, 0, 0.8, BLACK], [-0.8, 0, 0.8, RED]],
  'red-wire': [[0, 0, 1.6, RED]],
  'black-wire': [[0, 0, 1.6, BLACK]],
  'thin-wire': [[0, 0, 0.8, BLACK]],
  'heat-shrink': [[0, 0, 2.6, BLACK]],
};

const JST: Plug = [12, 5.4, 8, WHITE], USB_A: Plug = [13, 6, 20, BLACK], RJ45: Plug = [12, 9, 20, 0xbfd3e6];
export const XT30: Plug = [11, 5.4, 14, YELLOW], XT30_4: Plug = [15.5, 5.6, 13, 0x1d1e21];
export const PLUGS: Record<string, [Plug | null, Plug | null]> = {
  actuator: [XT30_4, XT30_4],
  ethernet: [RJ45, RJ45],
  'head-power': [XT30, XT30],
  battery: [null, [21, 9.5, 20, YELLOW]],
  speaker: [JST, null],
  hat: [JST, JST],
  'usb-c': [[9, 5, 14, BLACK], USB_A],
  camera: [[8, 4, 5, WHITE], USB_A],
  fan: [JST, null],
};

const TWIST = (2 * Math.PI) / 0.085;

/** The bundle along evenly spaced points (metres). Attributes: position, normal, color; `perRing` indices per step. */
export function bundle(centres: Vector3[], strands: Strand[]): { geometry: BufferGeometry; perRing: number } {
  const n = centres.length - 1, step = n ? centres[0].distanceTo(centres[1]) : 0;
  // Outline of the bundle: the outer arc of every strand.
  const ring: { x: number; y: number; nx: number; ny: number; c: Color }[] = [];
  const single = strands.length === 1, arc = single ? 10 : 5;
  for (const [x, y, r, colour] of strands) {
    const mid = Math.atan2(y, x), half = r > 1.2 ? 1.5 : 1.1, c = new Color(colour);
    for (let a = 0; a < arc; a++) {
      const t = single ? (a / arc) * 2 * Math.PI : mid - half + (2 * half * a) / (arc - 1);
      ring.push({ x: (x + Math.cos(t) * r) / 1000, y: (y + Math.sin(t) * r) / 1000, nx: Math.cos(t), ny: Math.sin(t), c });
    }
  }
  const m = ring.length, pos = new Float32Array((n + 1) * m * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), index: number[] = [];
  const tangent = new Vector3(), was = new Vector3(), u = new Vector3(), v = new Vector3(), q = new Quaternion(), p = new Vector3();
  centres.forEach((c, i) => {
    tangent.subVectors(centres[Math.min(n, i + 1)], centres[Math.max(0, i - 1)]).normalize();
    if (i === 0) u.set(Math.abs(tangent.z) < 0.9 ? 0 : 1, 0, Math.abs(tangent.z) < 0.9 ? 1 : 0).cross(tangent).normalize();
    else u.applyQuaternion(q.setFromUnitVectors(was, tangent)).addScaledVector(tangent, -u.dot(tangent)).normalize();
    was.copy(tangent);
    v.crossVectors(tangent, u);
    const a = i * step * TWIST, ca = Math.cos(a), sa = Math.sin(a);
    ring.forEach((o, j) => {
      const at = 3 * (i * m + j), x = o.x * ca - o.y * sa, y = o.x * sa + o.y * ca, nx = o.nx * ca - o.ny * sa, ny = o.nx * sa + o.ny * ca;
      p.copy(c).addScaledVector(u, x).addScaledVector(v, y).toArray(pos, at);
      p.set(0, 0, 0).addScaledVector(u, nx).addScaledVector(v, ny).toArray(nor, at);
      o.c.toArray(col, at);
    });
    if (i < n) for (let j = 0; j < m; j++) {
      const a0 = i * m + j, a1 = i * m + ((j + 1) % m);
      index.push(a0, a1, a0 + m, a1, a1 + m, a0 + m);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new BufferAttribute(nor, 3));
  geometry.setAttribute('color', new BufferAttribute(col, 3));
  geometry.setIndex(index);
  return { geometry, perRing: m * 6 };
}

/** A plain coloured box (mm) with the same attributes as a bundle, so both merge into one mesh. */
export function block([w, t, l, colour]: Plug): BufferGeometry {
  const g = new BoxGeometry(w / 1000, t / 1000, l / 1000).deleteAttribute('uv') as BufferGeometry;
  const c = new Color(colour), n = g.getAttribute('position').count, col = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) c.toArray(col, 3 * i);
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}
