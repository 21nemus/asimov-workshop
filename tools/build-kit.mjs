// Builds src/data/kit.json: the manual's module checklists (every part, how many, and the step
// that uses it), each row matched to its CAD parts, plus how every CAD part lies on a table.
//   rows    from the pinned docs export; names, counts and links only, no instruction text
//   parts   through the step tables already matched in src/data/lessons.json
//   poses   from the shipped CAD mesh (tools/lay-flat.mjs)
// Usage: node tools/build-kit.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { docsHash, docsPin, pages, plain, tableRows } from './docs-pages.mjs';
import { loadCad } from './cad-mesh.mjs';
import { layFlat } from './lay-flat.mjs';

const BASE = 'https://docs.asimov.inc/asimov/1/build/assembly-preparations/part-organisation';
const MODULES = [
  { id: 'left-leg', title: 'Left leg', number: '600' },
  { id: 'right-leg', title: 'Right leg', number: '500' },
  { id: 'pelvis', title: 'Pelvis', number: '200' },
  { id: 'left-arm', title: 'Left arm', number: '400' },
  { id: 'right-arm', title: 'Right arm', number: '300' },
  { id: 'torso', title: 'Torso', number: '100' },
  { id: 'head', title: 'Head', number: '700' },
  { id: 'cables', title: 'Cables', number: null },
];
const SECTIONS = { Actuators: 'actuators', 'Main Parts': 'parts', 'Fasteners (optional)': 'fasteners', 'Cables (optional)': 'cables', 'Wire and connector kit (optional)': 'cables' };

const lessons = JSON.parse(readFileSync('src/data/lessons.json', 'utf8')).lessons;
const steps = lessons.flatMap((l) => l.steps);
const stepByUrl = new Map(steps.map((s) => [s.url, s.id]));
const cad = await loadCad();

// What each docs item is in the CAD, gathered over every step that places it.
const placed = new Map();
const add = (name, list) => placed.set(name, [...(placed.get(name) ?? []), ...list]);
for (const l of lessons) for (const s of l.steps) {
  for (const r of s.rows) add(`${l.id}|${r.name}`, r.cad);
  for (const g of s.fastenerGroups) add(`${l.id}|${g.name}`, g.cad);
}
// One checklist row can stand for items the steps number apart (the four rod ends of an ankle), and
// the charge port comes attached to the battery.
const ALSO = { '600_19X': ['600_21X'], '500_19X': ['500_21X'], '100_11X': ['100_18X'] };
/** The head is built in the torso module's steps. */
const lessonOf = (id) => (id === 'head' ? 'torso' : id);
const taken = new Set();
function cadFor(moduleId, names, qty) {
  const lists = names.map((n) => placed.get(`${lessonOf(moduleId)}|${n}`)).filter(Boolean);
  const free = lists.flat().filter((i) => !taken.has(i));
  // Torso and head share some bolt sizes: the head takes the ones on its own bodies.
  const head = (i) => /^neck_/.test(cad.parts[i].body);
  const own = moduleId === 'head' ? free.filter(head) : moduleId === 'torso' ? free.filter((i) => !head(i)) : free;
  const got = lessonOf(moduleId) === 'torso' ? [...own, ...free.filter((i) => !own.includes(i))].slice(0, Math.max(qty, lists.length)) : free;
  for (const i of got) taken.add(i);
  return got;
}

const problems = [];
const modules = MODULES.map((mod) => {
  const url = `${BASE}/${mod.id}`;
  const page = pages.get(url);
  if (!page) throw new Error(`no checklist page ${url}`);
  const required = Number(page.text.match(/checklist: (\d+) required rows/)?.[1] ?? 0);
  const rows = [];
  for (const block of page.text.split('\n## ').slice(1)) {
    const heading = block.split('\n', 1)[0].trim();
    const section = SECTIONS[heading];
    if (!section) throw new Error(`${mod.id}: unknown section "${heading}"`);
    for (const cells of tableRows(block)) {
      const [cell, qtyText, a, b] = cells;
      const text = plain(cell), details = b === undefined ? '' : plain(a);
      const usedIn = [...(b ?? a).matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map(([, title, href]) => {
        const target = href.replace(/\.md$/, '');
        const step = stepByUrl.get(target);
        return step ? { step } : { title, url: target };
      });
      const qty = /^\d+$/.test(qtyText) ? Number(qtyText) : null;
      const number = cell.match(/`(\d{3}_\d{2}[A-Z])`/)?.[1] ?? text.match(/^ASV1_(\d{3}_\d{2}[A-Z])$/)?.[1] ?? null;
      const actuators = section === 'actuators' ? [...details.matchAll(/ID (\d+): ([^(;]+?) \(part (\d{3}_\d{2}[A-Z])\)/g)].map(([, id, role, part]) => ({ id: Number(id), role, part })) : [];
      const label = text.replace(/\s*\((?:part|ID) [^)]*\)/g, '').replace(/^ASV1_\d{3}_\d{2}[A-Z]$/, '').replace(/ actuator$/, '').trim() || null;
      let parts = [];
      if (actuators.length) parts = actuators.flatMap((x) => cadFor(mod.id, [`ASV1_${x.part}`], 1));
      else if (section !== 'cables') parts = cadFor(mod.id, number ? [number, ...(ALSO[number] ?? [])].map((n) => `ASV1_${n}`) : [text, `${text}s`], qty ?? 1);
      if (section !== 'cables' && parts.length % qty) problems.push(`${mod.id}: ${text}: checklist ${qty}, CAD ${parts.length}`);
      if (section !== 'cables' && !parts.length) problems.push(`${mod.id}: ${text}: not in the CAD`);
      rows.push({
        id: `${mod.id}/${(number ?? text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
        section, number, label, qty, ...(actuators.length ? { actuators } : {}), ...(section === 'cables' && details ? { details } : {}), usedIn, cad: parts,
      });
    }
  }
  const counted = rows.filter((r) => r.section === 'actuators' || r.section === 'parts').length;
  if (counted !== required) throw new Error(`${mod.id}: ${counted} rows read, the page states ${required}`);
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new Error(`${mod.id}: row ids repeat`);
  return { ...mod, url, required, rows };
});

// ---- parts that ride on another one ----
// Inserts and pressed bearings are in no checklist: they arrive inside a listed part. A listed item
// that the CAD models as several products (a pillow block and its bearing) stays together as well.
const distance = (i, points) => { // from the centre of part i to the nearest corner of another part
  const [x, y, z] = cad.parts[i].center;
  let best = Infinity;
  for (let k = 0; k < points.length; k += 3) best = Math.min(best, (points[k] - x) ** 2 + (points[k + 1] - y) ** 2 + (points[k + 2] - z) ** 2);
  return Math.sqrt(best);
};
const cloud = new Map();
const pointsOf = (i) => { if (!cloud.has(i)) cloud.set(i, cad.points(i)); return cloud.get(i); };
const nearest = (i, hosts) => hosts.map((h) => ({ h, d: distance(i, pointsOf(h)) })).sort((a, b) => a.d - b.d)[0];
const riders = [];
/** Not laid out: bolts the CAD has beyond the documented count, and two inserts it hangs on the wrong link. */
const leftOut = [];
for (const m of modules) for (const r of m.rows) {
  if (!r.cad.length || r.cad.length <= r.qty || ALSO[r.number]) continue;
  const extra = r.cad.splice(r.qty);
  for (const i of extra) riders.push([i, nearest(i, r.cad).h]);
}
const listed = new Set(modules.flatMap((m) => m.rows.flatMap((r) => r.cad)));
const riding = new Set(riders.map(([i]) => i));
const mainParts = modules.flatMap((m) => m.rows.filter((r) => r.section === 'parts' || r.section === 'actuators').flatMap((r) => r.cad));
for (const p of cad.parts) {
  if (listed.has(p.i) || riding.has(p.i)) continue;
  const near = nearest(p.i, mainParts.filter((h) => cad.parts[h].body === p.body));
  if (near.d > 0.02 || /DIN (912|7991)/.test(p.name)) leftOut.push(p.i);
  else riders.push([p.i, near.h]);
}

// ---- how every part lies on the table ----
const round = (v, digits) => Number(v.toFixed(digits));
const poses = cad.parts.map((p) => {
  // Bolts and standoffs lie on their side; nuts and washers lie flat.
  const longest = p.size.indexOf(Math.max(...p.size)), bolt = (p.kind === 'fastener' && !/Nut|Washer|Insert/i.test(p.name)) || /_700_12X$/.test(p.name);
  const { turn, size, centre } = layFlat(cad.points(p.i), bolt ? { long: [0, 1, 2].map((k) => (k === longest ? 1 : 0)) } : {});
  // The part turns about its box centre, which is not quite the centre of the turned box.
  const shift = new Vector3(...centre).sub(new Vector3(...p.center).applyQuaternion(new Quaternion(...turn)));
  return [...turn.map((v) => round(v, 5)), ...size.map((v) => round(v, 5)), ...shift.toArray().map((v) => round(v, 5))];
});

writeFileSync('src/data/kit.json', `${JSON.stringify({
  note: 'Generated by tools/build-kit.mjs: module checklists of the manual, matched to the CAD. Quantities come from the assembly instructions, not from a shipping manifest (as the manual states).',
  source: { url: 'https://docs.asimov.inc/asimov/1/build/assembly-preparations', sha256: docsHash, retrievedAt: docsPin.retrievedAt },
  modules,
  riders,
  leftOut,
})}\n`);
writeFileSync('public/robot/lay.json', `${JSON.stringify({
  note: 'Generated by tools/build-kit.mjs from asimov-cad.glb (CERN-OHL-S-2.0). Per part: turn from the body frame to the table (x, y, z, w), size on the table (width, height, depth) and shift of its centre, metres.',
  poses,
})}\n`);
for (const m of modules) console.log(`${m.title.padEnd(10)} ${m.required} required of ${m.rows.length} rows, ${m.rows.reduce((n, r) => n + r.cad.length, 0)} CAD parts`);
console.log(`${riders.length} CAD parts ride on a listed one: ${[...new Set(riders.map(([i]) => cad.parts[i].name.replace(/\.STEP.*$/, '')))].join(', ')}`);
console.log(`left out: ${leftOut.map((i) => `${cad.parts[i].name} (${cad.parts[i].body})`).join(', ')}`);
for (const p of problems) console.log(`  ${p}`);
