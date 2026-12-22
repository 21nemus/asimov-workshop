// The cable pack on its kit sheet: every cable at its real length, folded or coiled to fit its
// field, and the small connectors. Pure geometry; how they lie is illustrative.
import type { KitRow } from '../catalog/kit.ts';

export interface KitRun {
  /** Cross-section and connectors (see cable-geometry.ts). */
  kind: string;
  /** Centre line in the field: x to the right, z towards the reader, y above the paper (metres). */
  path: [number, number, number][];
  /** Which ends carry a connector. */
  plugs: [boolean, boolean];
}
/** A connector lying in the field. */
export interface KitPiece { kind: 'wago' | 'xt30'; x: number; z: number }
export interface KitBundle { title: string; sub: string; w: number; d: number; runs: KitRun[]; pieces: KitPiece[] }

const LIFT = 0.0035;
/** Longest straight run before a cable is folded back. */
const RUN = 0.31;
const PITCH = 0.019;

const lengthOf = (p: [number, number, number][]) => p.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - p[k][0], q[1] - p[k][1], q[2] - p[k][2]), 0);

/** One cable, straight or folded once; `half` is half its fold's depth. */
function line(length: number): { path: [number, number, number][]; w: number; d: number } {
  if (length <= RUN) return { path: Array.from({ length: 13 }, (_, k) => [(k / 12 - 0.5) * length, LIFT, Math.sin((k / 12) * Math.PI * 2) * 0.0022] as [number, number, number]), w: length, d: 0 };
  const r = PITCH / 2, a = (length - Math.PI * r) / 2, path: [number, number, number][] = [];
  for (let k = 0; k <= 8; k++) path.push([-a / 2 + (a * k) / 8, LIFT, -r]);
  for (let k = 1; k < 8; k++) path.push([a / 2 + Math.sin((k / 8) * Math.PI) * r, LIFT, -Math.cos((k / 8) * Math.PI) * r]);
  for (let k = 0; k <= 8; k++) path.push([a / 2 - (a * k) / 8, LIFT, r]);
  return { path, w: a + r, d: 2 * r };
}

/** A long cable rolled up, one end reaching out. */
function coil(length: number, thick: number): { path: [number, number, number][]; w: number; d: number } {
  const path: [number, number, number][] = [[-0.075, LIFT, 0.047], [-0.04, LIFT, 0.0475]];
  const pitch = thick * 1.12;
  let r = 0.0475;
  for (let a = 0; lengthOf(path) < length; a += Math.PI / 12) {
    r = 0.0475 - (pitch * a) / (2 * Math.PI);
    path.push([-0.004 + Math.sin(a) * r, LIFT + (a < 0.6 ? 0 : 0.0004), Math.cos(a) * r]);
  }
  return { path, w: 0.13, d: 0.1 };
}

const SHAPES: [RegExp, string, string, string][] = [
  // [row label, kind, printed title, printed second line]
  [/^(\d+) mm double-ended XT30/, 'actuator', '$1 mm', 'a plug at each end'],
  [/^(\d+) mm single-ended XT30/, 'actuator', '$1 mm', 'one plug, bare wires'],
  [/^(\d+) mm Ethernet cable/, 'ethernet', '$1 mm', 'Ethernet'],
  [/^(\d+) mm USB-C to USB-A cable/, 'usb-c', '$1 mm', 'USB-C to USB-A'],
  [/^(\d+) mm JST-XH to JST-XH cable/, 'hat', '$1 mm', 'JST-XH to JST-XH'],
  [/^USB-A to JST-ZHR4 cable/, 'camera', 'Camera cable', 'USB-A to JST-ZHR4'],
  [/^AWG 17 red wire/, 'red-wire', 'AWG 17 red', 'head power cable'],
  [/^AWG 17 black wire/, 'black-wire', 'AWG 17 black', 'head power cable'],
  [/^AWG 26 wire/, 'thin-wire', 'AWG 26 wire', 'speaker leads'],
  [/^Heat-shrink tubing/, 'heat-shrink', 'Heat-shrink', 'AWG 17 and 26'],
  [/^WAGO connector/, 'wago', 'WAGO', 'lever connector'],
  [/^XT30-(Male|Female) connector/, 'xt30', 'XT30 $1', 'head power cable'],
];

export function cableBundle(row: KitRow): KitBundle {
  const label = row.label!, shape = SHAPES.find(([re]) => re.test(label));
  if (!shape) throw new Error(`no shape for ${label}`);
  const [re, kind, title, sub] = shape, fill = (t: string) => label.match(re)![0].replace(re, t);
  const out: KitBundle = { title: fill(title), sub, w: 0, d: 0, runs: [], pieces: [] };
  const n = row.qty ?? 1, mm = Number(label.match(/^(\d+) mm/)?.[1] ?? 0);
  if (kind === 'wago' || kind === 'xt30') {
    const cols = Math.ceil(n / 2), cw = 0.024, cd = 0.026, lines = n > 1 ? 2 : 1;
    for (let k = 0; k < n; k++) out.pieces.push({ kind, x: ((k % cols) - (cols - 1) / 2) * cw, z: (Math.floor(k / cols) - (lines - 1) / 2) * cd });
    out.w = cols * cw; out.d = lines * cd;
    return out;
  }
  if (kind === 'heat-shrink') {
    for (let k = 0; k < 5; k++) out.runs.push({ kind, path: [[-0.02, LIFT, (k - 2) * 0.009], [0.02, LIFT, (k - 2) * 0.009]], plugs: [false, false] });
    out.w = 0.05; out.d = 0.045;
    return out;
  }
  const wire = /-wire$/.test(kind);
  if (wire || mm >= 1000) {
    const c = coil(wire ? 1 : mm / 1000, kind === 'ethernet' ? 0.0062 : kind === 'thin-wire' ? 0.0024 : 0.0036);
    return { ...out, w: c.w, d: c.d, runs: [{ kind, path: c.path, plugs: [!wire, !wire] }] };
  }
  const one = line((mm || 250) / 1000), step = one.d + (one.d ? 0.024 : PITCH);
  for (let k = 0; k < n; k++) out.runs.push({ kind, path: one.path.map(([x, y, z]) => [x, y, z + (k - (n - 1) / 2) * step]), plugs: [true, !/single-ended/.test(label)] });
  // Room for the connectors beyond the ends.
  out.w = one.w + 0.03; out.d = one.d + (n - 1) * step + 0.016;
  return out;
}
