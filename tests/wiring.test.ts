// The wiring map: complete, consistent with Asimov's lists and with the assembly steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import partsTable from '../public/robot/parts.json' with { type: 'json' };
import { LESSONS } from '../src/catalog/catalog.ts';
import { BUSES, WIRING, actuatorById, chains, isMotorBus, leadName, leadsAt, stageText, type Cable } from '../src/catalog/wiring.ts';
import { fitted } from '../src/build/cables.ts';

const steps = LESSONS.flatMap((l) => l.steps);
const motor = WIRING.cables.filter((c) => isMotorBus(c.bus));

test('wiring: 25 actuators on five buses, linked by the 32 listed motor leads', () => {
  assert.deepEqual(WIRING.actuators.map((a) => a.id), Array.from({ length: 25 }, (_, k) => k + 1));
  for (const a of WIRING.actuators) assert.equal(partsTable.parts[a.part].model, a.model, `ID ${a.id}`);
  const leads = motor.flatMap((c) => c.leads);
  assert.equal(leads.length, 32);
  assert.ok(leads.every((l) => l.mm! > 0 && l.source), 'a motor lead without a length or a source line');
  assert.equal(new Set(leads.map((l) => l.source)).size, 32, 'two leads from one line of the list');
  const reached = new Set(motor.flatMap((c) => c.ends.flatMap((e) => (e.actuator ? [e.actuator] : []))));
  assert.equal(reached.size, 25);
  assert.match(WIRING.source.commit, /^[0-9a-f]{40}$/);
});

test('wiring: every cable has two ends and one bus, and each bus is an unbroken chain', () => {
  assert.equal(new Set(WIRING.cables.map((c) => c.id)).size, WIRING.cables.length);
  for (const c of WIRING.cables) assert.equal(c.ends.length, 2, c.id);
  const seen: Cable[] = [];
  const same = (a: Cable['ends'][number], b: Cable['ends'][number]) => (a.actuator !== undefined ? a.actuator === b.actuator : a.board === b.board);
  for (const b of BUSES) for (const chain of chains(b.id)) chain.forEach((l, k) => {
    assert.equal(l.cable.bus, b.id);
    seen.push(l.cable);
    if (k) assert.ok(same(chain[k - 1].to, l.from), `${b.id}: ${l.cable.id} does not start where ${chain[k - 1].cable.id} ends`);
  });
  assert.deepEqual(seen.map((c) => c.id).sort(), WIRING.cables.map((c) => c.id).sort());
});

test('wiring: no cable is drawn longer than it is, and its path meets both sockets', () => {
  for (const c of WIRING.cables) {
    const listed = c.leads.reduce((n, l) => n + (l.mm ?? NaN), 0);
    if (!Number.isNaN(listed)) assert.ok(c.drawn <= listed, `${c.id}: drawn ${c.drawn} mm, listed ${listed} mm`);
    const first = c.leads[0].path.slice(0, 3), last = c.leads.at(-1)!.path.slice(-3);
    const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    assert.ok(gap(first, c.ends[0].at) < 20, `${c.id} starts ${gap(first, c.ends[0].at).toFixed(0)} mm from its socket`);
    assert.ok(gap(last, c.ends[1].at) < 20, `${c.id} ends ${gap(last, c.ends[1].at).toFixed(0)} mm from its socket`);
    for (const l of c.leads) assert.ok(l.path.length % 3 === 0 && l.path.every(Number.isFinite), c.id);
  }
});

test('wiring: stages name real steps, in build order, and end with the whole cable in place', () => {
  const order = new Map(steps.map((s, k) => [s.id, k]));
  for (const c of WIRING.cables) for (const l of c.leads) {
    assert.ok(l.stages.length, `${c.id} is never fitted`);
    for (const s of l.stages) {
      if (s.step.includes('/')) assert.ok(order.has(s.step), `${c.id}: no step ${s.step}`);
      assert.ok(s.from >= 0 && s.to <= 1 && s.from < s.to, `${c.id} at ${s.step}`);
      assert.ok(stageText(c, l, s).length > 10);
    }
    const end = l.stages.at(-1)!;
    assert.deepEqual([end.from, end.to], [0, 1], `${c.id} is not complete after ${end.step}`);
    assert.deepEqual(fitted(l, () => true, 'none')?.to, 1, c.id);
    assert.equal(fitted(l, () => false, 'none'), null, `${c.id} shows before it is fitted`);
  }
});

test('wiring: every motor cable the manual lists in a step is worked on in that step', () => {
  for (const s of steps) for (const row of s.cables) {
    if (!/XT30 \(2\+2\)/.test(row.name)) continue;
    const here = leadsAt(s.id).filter(({ cable, lead }) => leadName(cable, lead) === row.name).length;
    assert.ok(here >= (row.count ?? 1), `${s.id}: ${row.count} x ${row.name} listed, ${here} on the map`);
  }
  assert.equal(actuatorById(4).name, 'Left Knee');
});
