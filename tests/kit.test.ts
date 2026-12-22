// The kit in BUILD: every CAD part lies on a sheet exactly once, nothing overlaps, everything fits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import partsTable from '../public/robot/parts.json' with { type: 'json' };
import { LESSONS } from '../src/catalog/catalog.ts';
import { KIT, isRequired } from '../src/catalog/kit.ts';
import { cablesFrom } from '../src/catalog/wiring.ts';
import { cableBundle } from '../src/build/kit-cables.ts';
import { LABEL, layoutKit, type LayPose } from '../src/build/kit-layout.ts';
import { MAT } from '../src/scene/layout.ts';

const lay = JSON.parse(readFileSync(new URL('../public/robot/lay.json', import.meta.url), 'utf8')) as { poses: LayPose[] };
const rows = KIT.modules.flatMap((m) => m.rows);
const steps = new Set(LESSONS.flatMap((l) => l.steps.map((s) => s.id)));

test('kit: every CAD part is accounted for exactly once', () => {
  const seen = new Map<number, string>();
  const note = (i: number, where: string) => { assert.ok(!seen.has(i), `part ${i} in ${seen.get(i)} and ${where}`); seen.set(i, where); };
  for (const r of rows) for (const i of r.cad) note(i, r.id);
  for (const [rider] of KIT.riders) note(rider, 'riders');
  for (const i of KIT.leftOut) note(i, 'leftOut');
  assert.equal(seen.size, partsTable.parts.length);
  assert.equal(lay.poses.length, partsTable.parts.length);
  // A part that arrives inside another one lies on the sheet with it.
  const placed = new Set(rows.flatMap((r) => r.cad));
  for (const [rider, host] of KIT.riders) assert.ok(placed.has(host), `the host of ${rider} is not on a sheet`);
});

test('kit: ids are unique, amounts match the CAD, every item says where it is used', () => {
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const r of rows) {
    // One battery: the CAD draws its connector as a body of its own.
    if (r.id === 'torso/100-11x') { assert.deepEqual(r.cad.map((i) => partsTable.parts[i].name), ['ASV1_100_11X', 'XT60F']); assert.equal(r.qty, 1); }
    else if (r.cad.length && r.qty !== null) assert.equal(r.cad.length, r.qty, `${r.id}: ${r.cad.length} in the CAD, ${r.qty} listed`);
    if (r.actuators) assert.equal(r.actuators.length, r.cad.length, r.id);
    assert.ok(r.usedIn.length, `${r.id} has no use`);
    for (const u of r.usedIn) {
      if ('step' in u) assert.ok(steps.has(u.step), `${r.id}: no step ${u.step}`);
      else assert.match(u.url, /^https:\/\/docs\.asimov\.inc\//);
    }
  }
  assert.deepEqual(rows.flatMap((r) => r.actuators?.map((a) => a.id) ?? []).sort((a, b) => a - b), Array.from({ length: 25 }, (_, k) => k + 1));
  for (const m of KIT.modules) assert.equal(m.rows.filter(isRequired).length, m.required, m.id);
});

for (const narrow of [false, true]) {
  test(`kit sheets (${narrow ? 'two columns, phones' : 'wide'}): on the mat, apart, every field inside its sheet and clear of the others`, () => {
    const sheets = layoutKit(KIT.modules, lay.poses, narrow);
    assert.equal(sheets.length, 8);
    const x = sheets.flatMap((s) => [s.x - s.w / 2, s.x + s.w / 2]), z = sheets.flatMap((s) => [s.z - s.d / 2, s.z + s.d / 2]);
    // The reader looks along the mat: the sheets' width runs across it, their depth along it.
    assert.ok(Math.max(...x) - Math.min(...x) <= MAT.maxZ - MAT.minZ, 'wider than the mat');
    assert.ok(Math.max(...z) - Math.min(...z) <= MAT.maxX - MAT.minX, 'longer than the mat');
    sheets.forEach((a, k) => sheets.slice(k + 1).forEach((b) => {
      assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 1e-9 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 - 1e-9, `${a.module.id} overlaps ${b.module.id}`);
    }));
    for (const s of sheets) {
      assert.deepEqual(new Set(s.cells.map((c) => c.row.id)), new Set(s.module.rows.map((r) => r.id)), `${s.module.id}: a row without a field`);
      assert.deepEqual(s.cells.flatMap((c) => c.places.map((p) => p.part)).sort((p, q) => p - q), s.module.rows.flatMap((r) => r.cad).sort((p, q) => p - q));
      // A field reaches down over its label.
      const box = s.cells.map((c) => ({ t: c.title, x0: c.x - c.w / 2, x1: c.x + c.w / 2, z0: c.z - c.d / 2, z1: c.z + c.d / 2 + LABEL }));
      for (const b of box) assert.ok(b.x0 >= -s.w / 2 && b.x1 <= s.w / 2 && b.z0 >= -s.d / 2 && b.z1 <= s.d / 2 + 1e-9, `${s.module.id}: ${b.t} sticks out`);
      box.forEach((a, k) => box.slice(k + 1).forEach((b) => assert.ok(a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || a.z1 <= b.z0 + 1e-9 || b.z1 <= a.z0 + 1e-9, `${s.module.id}: ${a.t} overlaps ${b.t}`)));
    }
  });
}

test('cable pack: every item has a drawing at its listed length, and leads to the wiring map', () => {
  for (const r of rows.filter((x) => x.section === 'cables')) {
    const b = cableBundle(r), mm = Number(r.label!.match(/^(\d+) mm/)?.[1] ?? 0);
    assert.ok(b.runs.length + b.pieces.length > 0, r.label!);
    assert.ok(cablesFrom(r.label!).length, `${r.label} becomes no cable`);
    if (!mm) continue;
    for (const run of b.runs) {
      const drawn = run.path.slice(1).reduce((n, q, k) => n + Math.hypot(q[0] - run.path[k][0], q[1] - run.path[k][1], q[2] - run.path[k][2]), 0) * 1000;
      assert.ok(Math.abs(drawn - mm) < 0.05 * mm, `${r.label}: drawn ${drawn.toFixed(0)} mm`);
    }
  }
});
