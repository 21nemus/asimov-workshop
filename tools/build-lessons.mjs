// Resolves the documented assembly steps (src/data/assembly.json) onto the CAD parts
// (public/robot/parts.json) and writes src/data/lessons.json:
//   - every docs part row -> the CAD part instances it refers to (with a note where the docs
//     abbreviate numbering, e.g. "2 x 600_19X" for CAD 600_19X + 600_20X, or where docs and CAD
//     give the same part a different name),
//   - a step that brings in a unit prepared earlier (battery, RPU, head) places that unit's parts,
//   - every docs fastener line ("M4x10 Socket bolt x 8") -> that many CAD fasteners of the same
//     size and head type, chosen nearest to the step's parts; mismatched counts are reported,
//   - docs items the CAD assembly does not contain (shoes, connectors) -> listed, never drawn,
//   - CAD parts no step mentions (heat-set inserts, pressed bearings) -> "prepared beforehand".
// `rows` keeps the link between a docs row and its CAD parts for the kit checklist (build-kit.mjs).
// Usage: node tools/build-lessons.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const assembly = JSON.parse(readFileSync('src/data/assembly.json', 'utf8'));
const { parts } = JSON.parse(readFileSync('public/robot/parts.json', 'utf8'));
const kin = JSON.parse(readFileSync('src/data/kinematics.json', 'utf8'));

// Same part, different name in the docs and in the pinned CAD assembly. The thigh covers were
// renamed upstream after our pin: ASV1_500_07C.STEP and ASV1_600_07C.STEP at asimov-1@844a6e6 have
// the same SHA-256 as ASV1_500_14C.STEP and ASV1_600_14C.STEP at f71f3fe.
const RENAMED = {
  ASV1_500_07C: { cad: 'ASV1_500_14C', note: 'The docs call this part 500_07C; the pinned CAD still has its earlier name, 500_14C. The part files are identical.' },
  ASV1_600_07C: { cad: 'ASV1_600_14C', note: 'The docs call this part 600_07C; the pinned CAD still has its earlier name, 600_14C. The part files are identical.' },
  ASV1_200_09C: { cad: 'ASV1_200_09', note: null },
};
// Hardware the docs list by name only -> how its CAD instances are named. One docs item can be
// several CAD products (a pillow block and its bearing). `null`: not in the CAD assembly.
const NAMED = {
  '6mm Bore 1-Side, 2-Post Pillow Block': [/^(mirror)?1602-0032/i, /^(mirror)?1600-0515/i],
  'Steel Set-Screw Collar': [/^(mirror)?2920-0001/i, /^(mirror)?2806-0005-0004/i],
  'M4 nylon-insert locknuts': [/M4 .*Locknut/i],
  'M6 nylon-insert locknuts': [/M6 .*Locknut/i],
  'M4 square nuts': [/Square Nut/i],
  'M3 steel washer': [/M3 .*Washer/i],
  'Head Board': [/^Head_Board/],
  'Media Hat Board': [/^MediaHat_Board/],
  Fan: [/^RPU FAN/],
  'Motion Control Board': [/^Motion Control Board/],
  'Power Distribution Board': [/^Power Distribution Board/],
  ASV1_100_14X: [/^Battery Switch/],
  ASV1_100_18X: [/^XT60F/],
  Shoe: null,
  'WAGO connector': null,
  '50 mm AWG 26 wire, cut from the wire and connector kit': null,
  'RPI5 Active Cooling Fan': null,
  'RPI5 RTC Battery': null,
};
// Steps whose bolts go into parts placed earlier: the part the instructions name.
const BOLTED_TO = {
  'left-arm/06': { any: 'ASV1_400_13C' }, 'right-arm/06': { any: 'ASV1_300_13C' },
  'left-arm/13': { 'M4x12 Socket bolt': 'ASV1_400_15C', 'M4x30 Socket bolt': 'ASV1_400_04B' },
  'right-arm/13': { 'M4x12 Socket bolt': 'ASV1_300_15C', 'M4x30 Socket bolt': 'ASV1_300_04B' },
  'pelvis/07': { 'M5x25 Socket bolt': 'ASV1_500_01B' }, 'pelvis/08': { 'M5x25 Socket bolt': 'ASV1_600_01B' },
  'torso/06': { any: 'ASV1_100_02A' },
};

// The sole's 15 M4x16 bolts are split over two steps. Step 11 takes four into the 6 mm pillow blocks
// and five of the seven along the shell; step 12 takes the four into the 12 mm pillow blocks and,
// through the shoe, the two at the toe and heel. Coordinates in the foot's frame, metres.
const inStep12 = ({ center: [x, y] }) => Math.abs(Math.abs(y) - 0.016) < 0.003 || (Math.abs(y) < 0.003 && (x < 0 || x > 0.1));
const SEATS = { 'M4x16 Flat bolt': { 11: (p) => !inStep12(p), 12: inStep12 } };

// World centre of each part at the MJCF reference pose (rough, for proximity only).
const bodyWorld = new Map(kin.bodies.map((b) => [b.name, b]));
function quatRotate([w, x, y, z], [vx, vy, vz]) {
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
const center = (p) => { const b = bodyWorld.get(p.body); const r = quatRotate(b.xquat0, p.center); return [r[0] + b.xpos0[0], r[1] + b.xpos0[1], r[2] + b.xpos0[2]]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const gap = (p, anchor) => Math.min(...anchor.map((c) => dist(center(p), c)));

/** Bolt type from a CAD name ("M4 x 10mm DIN 912 [Socket Head].") or a docs name ("M4x10 Socket bolt"). */
function boltType(name, size) {
  const m = name.match(/M(\d+(?:\.\d+)?)\s*(?:X\s*)?x\s*(\d+)\s*m?m?/i);
  if (!m) return null;
  let head = /7991|flat/i.test(name) ? 'flat' : /912|socket|socekt/i.test(name) ? 'socket' : null;
  // Unlabelled bolts: a flat bolt is as long as its nominal length, a socket head stands on top.
  if (!head && size) head = Math.max(...size) * 1000 < Number(m[2]) + Number(m[1]) / 2 ? 'flat' : 'socket';
  return head ? { dia: m[1], len: m[2], head, id: `M${m[1]}x${m[2]}-${head}` } : null;
}
const cadBolt = new Map(parts.filter((p) => p.kind === 'fastener' && !/Insert|Nut|Washer/i.test(p.name)).map((p) => [p.i, boltType(p.name, p.size)]));

const MODULE_CAD = { 'left-leg': 'ASV1_600', 'right-leg': 'ASV1_500', pelvis: 'ASV1_200', 'left-arm': 'ASV1_400', 'right-arm': 'ASV1_300', torso: null };
/** Placed directly in the full-body assembly, outside every module (torso parts, shared bolts). */
const topLevel = (p) => p.module === 'Asimov_1' || !/^ASV1(_[2-7]00)?$/.test(p.module);
// Parts belonging to a module: its CAD sub-assembly, plus parts numbered for it at the top level.
// The torso has no sub-assembly: it is the ASV1-level parts, the head and what is left on top.
const inModule = (modId) => {
  const cad = MODULE_CAD[modId];
  if (cad) return (p) => p.module === cad || (p.partNumber ?? '').startsWith(`${cad}_`);
  return (p) => p.module === 'ASV1' || p.module === 'ASV1_700' || (p.module !== 'Asimov_1' && topLevel(p) && !/^ASV1_[2-6]00_/.test(p.partNumber ?? ''));
};
const used = new Set();
const setups = new Map(assembly.setups.map((s) => [s.id, s]));

// ---- 1. parts of every step ----
const work = assembly.modules.map((mod) => {
  const pool = parts.filter(inModule(mod.id));
  const placed = [];
  const steps = mod.steps.map((step) => {
    const newParts = [], notes = [], items = [], groups = [], rows = [];
    const place = (row, near) => {
      const got = find(row, near);
      rows.push({ name: row.partNumber ?? row.raw, cad: got });
      return got;
    };
    const find = (row, near) => {
      const want = row.count ?? 1;
      const renamed = RENAMED[row.partNumber];
      const named = NAMED[row.partNumber ?? row.raw];
      let matches = [];
      if (named === null) { items.push({ name: row.raw, count: row.count, countNote: row.countNote }); return []; }
      if (named) {
        // Take `want` of each CAD product, the nearest to what this step places.
        const pick = (re) => pool.filter((p) => !used.has(p.i) && re.test(p.name)).sort((a, b) => (near.length ? gap(a, near) - gap(b, near) : 0)).slice(0, want);
        matches = named.flatMap(pick);
      } else {
        if (!row.partNumber) throw new Error(`${step.id}: "${row.raw}" needs an entry in NAMED`);
        const pn = renamed?.cad ?? row.partNumber;
        const exact = pool.filter((p) => p.partNumber === pn || p.partNumber === `${pn}_SS`);
        matches = exact.filter((p) => !used.has(p.i)).slice(0, want);
        if (matches.length < want && exact.length) {
          // Docs abbreviate repeated hardware with one number; take the following CAD numbers with identical geometry.
          const base = exact[0];
          const dims = (q) => [...q.size].sort((a, b) => a - b);
          const sameShape = (q) => q.cadTriangles === base.cadTriangles && dims(q).every((v, k) => Math.abs(v - dims(base)[k]) < 2e-4);
          const siblings = pool.filter((p) => !used.has(p.i) && p.partNumber && p.partNumber !== base.partNumber && p.partNumber.slice(0, 9) === base.partNumber.slice(0, 9) && sameShape(p));
          siblings.sort((a, b) => a.partNumber.localeCompare(b.partNumber));
          const extra = siblings.slice(0, want - matches.length);
          if (extra.length) notes.push(`Docs list ${want} x ${row.raw}; the CAD numbers them ${[...matches, ...extra].map((p) => p.partNumber).join(', ')} (identical geometry).`);
          matches = [...matches, ...extra];
        }
      }
      if (!matches.length) notes.push(`No CAD part found for docs item ${row.raw}${row.label ? ` (${row.label})` : ''}.`);
      else if (renamed?.note) notes.push(renamed.note);
      for (const p of matches) used.add(p.i);
      return matches.map((p) => p.i);
    };
    /** Numbered parts first, so that nuts and washers can look for the parts they sit on. */
    const placeAll = (rows) => {
      const got = [];
      for (const named of [false, true]) for (const row of rows) {
        if (Boolean(NAMED[row.partNumber ?? row.raw]) !== named && NAMED[row.partNumber ?? row.raw] !== null) continue;
        if (NAMED[row.partNumber ?? row.raw] === null && named) continue;
        const anchor = (got.length ? got : placed.slice(-6)).map((i) => center(parts[i]));
        got.push(...place(row, anchor));
      }
      newParts.push(...got);
      return got;
    };
    // Units prepared earlier come in whole, before the parts this step adds to them.
    for (const c of step.carried) if (c.setup) {
      const s = setups.get(c.setup);
      const got = placeAll(s.parts);
      for (const f of s.fasteners) groups.push({ f, note: `in ${s.title}`, anchor: got });
    }
    const own = placeAll(step.parts);
    const before = placed.slice(-6);
    placed.push(...newParts);
    for (const f of step.fasteners) {
      const host = BOLTED_TO[step.id]?.[f.name] ?? BOLTED_TO[step.id]?.any;
      const hosts = host ? parts.filter((p) => p.partNumber === host).map((p) => p.i) : own.length ? own : newParts.length ? newParts : before;
      if (host && !hosts.length) throw new Error(`${step.id}: no CAD part ${host}`);
      groups.push({ f, note: f.countNote, anchor: hosts });
    }
    return { step, newParts, notes, items, groups, rows };
  });
  return { mod, pool, steps };
});

// ---- 2. fasteners: exact size and head first for every step, then other lengths for what is missing ----
const isBolt = (p, t) => !used.has(p.i) && cadBolt.get(p.i)?.id === t.id;
for (const { mod, steps } of work) {
  const mine = inModule(mod.id);
  for (const s of steps) for (const g of s.groups) {
    const t = boltType(g.f.name);
    const want = g.f.count ?? 0;
    const anchor = g.anchor.map((i) => center(parts[i]));
    // A bolt that joins two modules can sit in the other one's sub-assembly.
    const joined = s.step.requires.map((r) => r.split('/')[0]).filter((m) => m !== mod.id).map(inModule);
    const seat = mod.id.endsWith('leg') ? SEATS[g.f.name]?.[s.step.n] : null;
    const cands = parts.filter((p) => isBolt(p, t) && (!seat || seat(p)) && gap(p, anchor) < 0.25 && (mine(p) || topLevel(p) || joined.some((f) => f(p))));
    cands.sort((a, b) => gap(a, anchor) - gap(b, anchor));
    g.take = cands.slice(0, want);
    for (const p of g.take) used.add(p.i);
    g.want = want; g.type = t; g.at = anchor; g.mine = mine;
  }
}
for (const { steps } of work) for (const s of steps) for (const g of s.groups) {
  g.status = g.take.length === g.want ? 'matched' : g.take.length ? 'partial' : 'not-in-cad';
  if (g.take.length < g.want) {
    // Same diameter and head, different length: place the CAD bolts, report the difference.
    const alt = parts.filter((p) => { const c = cadBolt.get(p.i); return !used.has(p.i) && c && c.dia === g.type.dia && c.head === g.type.head && c.len !== g.type.len && (g.mine(p) || p.module === 'Asimov_1') && gap(p, g.at) < 0.1; });
    alt.sort((a, b) => gap(a, g.at) - gap(b, g.at));
    const extra = alt.slice(0, g.want - g.take.length);
    if (extra.length) {
      const lengths = [...new Set(extra.map((p) => cadBolt.get(p.i).id))].join(', ');
      s.notes.push(`${g.f.name}: the docs specify ${g.want}; the CAD has ${lengths} at this location (${extra.length}). Shown as modelled in the CAD.`);
      for (const p of extra) used.add(p.i);
      g.take.push(...extra);
      g.status = 'length-differs';
    }
  }
  if (g.take.length !== g.want) s.notes.push(`${g.f.name}: docs ${g.want}, CAD ${g.take.length} found near this step.`);
}

// ---- 3. write the lessons ----
const lessons = work.map(({ mod, pool, steps }) => {
  // Module parts the steps never mention.
  const prepared = pool.filter((p) => !used.has(p.i) && (/Insert/i.test(p.name) || /11X$|19X$|21X$/.test(p.partNumber ?? '') || p.kind === 'fastener'));
  const leftovers = pool.filter((p) => !used.has(p.i) && !prepared.includes(p));
  for (const p of prepared) used.add(p.i);
  const out = steps.map(({ step, newParts, notes, items, groups, rows }) => ({
    id: step.id, n: step.n, title: step.title, group: step.group, url: step.url, requires: step.requires, parts: newParts, rows,
    fastenerGroups: groups.map((g) => ({ name: g.f.name, type: g.type.id, docsCount: g.f.count, countNote: g.note, lock: g.f.lock, cad: g.take.map((p) => p.i), status: g.status })),
    cables: step.cables, items, tools: step.tools,
    carried: step.carried.map((c) => ({ text: c.text, count: c.count, url: c.setup ? setups.get(c.setup).url : null })), notes,
  }));
  const fast = out.flatMap((s) => s.fastenerGroups);
  console.log(`${mod.label.padEnd(15)} steps ${out.length}, parts placed ${out.reduce((n, s) => n + s.parts.length, 0)}, fasteners ${fast.reduce((n, g) => n + g.cad.length, 0)}/${fast.reduce((n, g) => n + (g.docsCount ?? 0), 0)} (${fast.filter((g) => g.status === 'matched').length}/${fast.length} lines exact), prepared ${prepared.length}, unplaced ${leftovers.length}: ${leftovers.map((p) => p.name).slice(0, 8).join(', ')}`);
  return { id: mod.id, label: mod.label, steps: out, prepared: prepared.map((p) => p.i), unplaced: leftovers.map((p) => p.i) };
});
const allUnused = parts.filter((p) => !used.has(p.i));
writeFileSync('src/data/lessons.json', JSON.stringify({ note: 'Generated by tools/build-lessons.mjs from src/data/assembly.json (docs) and public/robot/parts.json (CAD).', lessons, notInAnyLesson: allUnused.map((p) => p.i) }, null, 1));
console.log(`parts in no lesson: ${allUnused.length} (${[...new Set(allUnused.map((p) => p.name))].slice(0, 12).join(', ')})`);
for (const l of lessons) for (const s of l.steps) if (s.notes.length || s.items.length) console.log(`  ${s.id}: ${[...s.items.map((x) => `[listed only: ${x.name} x${x.count}]`), ...s.notes].join('\n     ')}`);
