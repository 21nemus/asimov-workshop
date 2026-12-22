// Lays the kit out on the floor: one sheet per module, every item in its own field with its label
// under it, sheets placed the way the robot is put together. Pure geometry, no rendering.
//
// Sheet frame: x to the right, z towards the person reading it, origin at the sheet's centre, metres.
import { isRequired, rowName, type KitModule, type KitRow } from '../catalog/kit.ts';
import { cableBundle, type KitBundle } from './kit-cables.ts';

/** From public/robot/lay.json: turn to the table (x, y, z, w), size on it (w, h, d), centre shift (x, y, z). */
export type LayPose = number[];

export interface KitPlace {
  part: number;
  /** Where the centre of the part's box goes, on the sheet. */
  x: number;
  z: number;
  /** Extra quarter turn on the table (bolts point away from the reader). */
  quarter: boolean;
}

export interface KitCell {
  row: KitRow;
  /** Printed under the parts: the number or name, and what is worth knowing about it. */
  title: string;
  sub: string;
  x: number;
  z: number;
  w: number;
  d: number;
  places: KitPlace[];
  /** What lies in a field of the cable pack instead of CAD parts. */
  cables?: KitBundle;
}

export interface KitSheet {
  module: KitModule;
  w: number;
  d: number;
  cells: KitCell[];
  /** Centre of the sheet on the floor plan (x to the right, z towards the reader). */
  x: number;
  z: number;
}

const GAP = 0.014;
/** Free space between fields, and the strip under each one that carries its label. */
const FIELD = 0.024;
export const LABEL = 0.03;
export const PAD = 0.04;
/** Title band at the top of each sheet. */
export const HEAD = 0.085;
/** Room a character of the printed label takes. */
const CHAR = 0.0082;
/** Seen from the front, a part hides a strip behind it this many times its height. */
const HIDES = 0.55;

/** A field that has no place yet; `h` is the height of its tallest part. */
type Block = KitCell & { h: number };

/** Parts of one field in a small grid, centred on the field. */
function block(row: KitRow, title: string, sub: string, parts: number[], poses: LayPose[]): Block {
  const bolts = row.section === 'fasteners';
  const size = parts.map((i) => { const [, , , , w, , d] = poses[i]; return bolts ? { w: d, d: w } : { w, d }; });
  const n = parts.length;
  const lines = bolts ? (n > 24 ? 3 : n > 7 ? 2 : 1) : n >= 4 ? 2 : 1;
  const cols = Math.ceil(n / lines);
  const cw = Math.max(...size.map((s) => s.w)) + (bolts ? 0.005 : GAP), cd = Math.max(...size.map((s) => s.d)) + (bolts ? 0.006 : GAP);
  const w = cols * cw - (bolts ? 0.005 : GAP), d = lines * cd - (bolts ? 0.006 : GAP);
  const places = parts.map((part, k) => {
    const line = Math.floor(k / cols), inLine = Math.min(cols, n - line * cols);
    return { part, x: (k % cols - (inLine - 1) / 2) * cw, z: (line - (lines - 1) / 2) * cd, quarter: bolts };
  });
  const text = Math.max(title.length + (parts.length > 1 ? 4 : 0), sub.length * 0.62) * CHAR;
  return { row, title, sub, w: Math.max(w, text), d, h: Math.max(...parts.map((i) => poses[i][5])), x: 0, z: 0, places };
}

/** Short forms for the printed labels; the list beside the sheet has the full names. */
const SHORT: [RegExp, string][] = [
  [/ bolt$/, ''], [/nylon-insert /, ''], [/ steel washer/, ' washer'], [/ hex standoff/, ' standoff'],
  [/^(\d+)mm Bore 1-Side, 2-Post Pillow Block/, '$1 mm pillow block'], [/^Steel Set-Screw Collar/, 'Set-screw collar'],
  [/^(\d+)mm D-Shaft Stainless Steel/, '$1 mm D-shaft'], [/ mm Stainless Steel Bar/, ' mm bar'], [/^Ball Joint Rod End/, 'Rod end'],
  [/ Distribution Board$/, ' board'], [/ Control Board$/, ' control'], [/ Hat Board$/, ' hat'], [/^RPI5 Active Cooling Fan/, 'Pi 5 fan'], [/^RPI5 RTC Battery/, 'Clock battery'], [/^32 GB /, ''],
];
const short = (s: string) => SHORT.reduce((t, [from, to]) => t.replace(from, to), s);

/** An item the CAD does not contain keeps a free field: it is in the box all the same. */
const empty = (row: KitRow): Block => ({ row, title: short(rowName(row)), sub: 'not in the CAD', w: 0.105, d: 0.045, h: 0, x: 0, z: 0, places: [] });

function blocks(m: KitModule, poses: LayPose[]): { actuators: Block[]; parts: Block[]; fasteners: Block[] } {
  const out = { actuators: [] as Block[], parts: [] as Block[], fasteners: [] as Block[] };
  for (const row of m.rows) {
    if (row.section === 'cables') {
      const cables = cableBundle(row), { title, sub, w, d } = cables;
      out.parts.push({ row, title, sub, w: Math.max(w, (title.length + 4) * CHAR, sub.length * 0.62 * CHAR), d, h: 0, x: 0, z: 0, places: [], cables });
    } else if (row.actuators) row.actuators.forEach((a, k) => out.actuators.push(block(row, `ID ${a.id}`, a.role, [row.cad[k]], poses)));
    else if (!row.cad.length) out.parts.push(empty(row));
    else if (isRequired(row)) out.parts.push(block(row, row.number ?? short(rowName(row)), row.number && row.label ? short(row.label) : '', row.cad, poses));
    else out.fasteners.push(block(row, short(row.label ?? rowName(row)), '', row.cad, poses));
  }
  out.actuators.sort((p, q) => Number(p.title.slice(3)) - Number(q.title.slice(3)));
  return out;
}

const deepestFirst = (p: Block, q: Block) => q.d - p.d || q.w - p.w;

/** Fills shelves of width `w` in the given order; returns the shelves with their depth. */
function shelves(list: Block[], w: number): { items: Block[]; d: number }[] {
  const out: { items: Block[]; used: number; d: number }[] = [];
  for (const b of list) {
    const s = out.find((x) => x.used + FIELD + b.w <= w);
    if (s) { s.items.push(b); s.used += FIELD + b.w; s.d = Math.max(s.d, b.d); } else out.push({ items: [b], used: b.w, d: b.d });
  }
  return out;
}

function pack(m: KitModule, poses: LayPose[], inner: number): KitSheet {
  const b = blocks(m, poses);
  const rows = [...shelves(b.actuators, inner), ...shelves(b.parts.sort(deepestFirst), inner), ...shelves(b.fasteners.sort(deepestFirst), inner)];
  const w = inner + 2 * PAD;
  let z = HEAD + PAD / 2;
  for (const s of rows) {
    // Spread the fields over the full width, unless the shelf is mostly empty.
    const free = inner - s.items.reduce((n, x) => n + x.w, 0);
    const gap = s.items.length > 1 ? Math.min(free / (s.items.length - 1), FIELD * 3) : 0;
    let x = PAD;
    // Tall parts stand further forward, so they do not hide the labels of the shelf behind them.
    z += Math.max(0, ...s.items.map((c) => c.h * HIDES - (s.d - c.d) - 0.012));
    for (const c of s.items) {
      c.x = x + c.w / 2 - w / 2;
      // Everything on a shelf stands on the same line, just above the labels.
      c.z = z + s.d - c.d / 2;
      x += c.w + gap;
    }
    z += s.d + LABEL + FIELD * 0.7;
  }
  const d = z - FIELD * 0.7 + PAD * 0.6;
  for (const s of rows) for (const c of s.items) c.z -= d / 2;
  const cells = rows.flatMap((s) => s.items.map(({ h: _, ...cell }): KitCell => cell));
  return { module: m, w, d, cells, x: 0, z: 0 };
}

/** The sheet of one module, in the width that comes closest to `aspect` (width / depth). */
export function layoutSheet(m: KitModule, poses: LayPose[], aspect = 1.3): KitSheet {
  let best: { sheet: KitSheet; score: number } | null = null;
  for (let inner = 0.5; inner <= 1.3; inner += 0.01) {
    const sheet = pack(m, poses, inner);
    const score = Math.abs(Math.log(sheet.w / sheet.d / aspect)) + sheet.w * sheet.d * 0.6;
    if (!best || score < best.score) best = { sheet, score };
  }
  return best!.sheet;
}

/**
 * All sheets on the floor: head, torso and pelvis down the middle, limbs on their own sides.
 * `narrow`: two columns, for a screen that is taller than wide.
 */
export function layoutKit(modules: KitModule[], poses: LayPose[], narrow = false, gap = 0.07): KitSheet[] {
  const aspect: Record<string, number> = { torso: 0.98, 'left-leg': 1.16, 'right-leg': 1.16 };
  const sheets = new Map(modules.map((m) => [m.id, layoutSheet(m, poses, aspect[m.id])]));
  const depth = (ids: string[]) => ids.reduce((n, id) => n + (sheets.get(id)?.d ?? 0), 0) + gap * (ids.length - 1);
  const spine = ['head', 'torso', 'pelvis'];
  const end = depth(narrow ? ['head', 'torso', 'right-arm', 'right-leg'] : spine) / 2;
  // Columns end on the same line, so the legs reach down beside the pelvis.
  const column = (ids: string[], x: (s: KitSheet) => number) => {
    let z = end - depth(ids);
    for (const id of ids) { const s = sheets.get(id); if (!s) continue; s.x = x(s); s.z = z + s.d / 2; z += s.d + gap; }
  };
  if (narrow) {
    column(['head', 'torso', 'right-arm', 'right-leg'], (s) => -(gap + s.w) / 2);
    column(['cables', 'pelvis', 'left-arm', 'left-leg'], (s) => (gap + s.w) / 2);
    return modules.map((m) => sheets.get(m.id)!);
  }
  const half = Math.max(...spine.map((id) => sheets.get(id)?.w ?? 0)) / 2;
  column(spine, () => 0);
  // The robot faces the reader, so its left side is on the reader's right.
  // Above the left arm there is room for the cable pack.
  column(['cables', 'left-arm', 'left-leg'], (s) => half + gap + s.w / 2);
  column(['right-arm', 'right-leg'], (s) => -(half + gap + s.w / 2));
  return modules.map((m) => sheets.get(m.id)!);
}
