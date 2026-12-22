// Before you build, After you build, the help in each step, and the addresses that lead there:
// everything they point at has to exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import partsTable from '../public/robot/parts.json' with { type: 'json' };
import { LESSONS } from '../src/catalog/catalog.ts';
import { HEX_KEYS, boltNamed, boltOf, keyFor } from '../src/catalog/bolts.ts';
import { cableById } from '../src/catalog/wiring.ts';
import { AFTER } from '../src/build/commission.ts';
import { PART_NUMBERS, partsIn, type Advice } from '../src/build/guide.ts';
import { BEFORE } from '../src/build/prep.ts';
import { SECTIONS, route } from '../src/build/section.ts';
import { STEP_HELP } from '../src/build/step-help.ts';

const names = new Set(partsTable.parts.map((p) => p.name));
const steps = new Map(LESSONS.flatMap((l) => l.steps.map((s) => [s.id, s] as const)));
const stages = [BEFORE, AFTER].flatMap((g) => g.stages.map((s) => ({ at: `${g.id}/${s.id}`, s })));

/** Part numbers named in a text have to light something up. The charge port is a bought part: its
 *  stage says itself what to light. */
function named(text: string, where: string): void {
  for (const n of text.match(PART_NUMBERS) ?? []) assert.ok(n === '100_18X' || partsIn(n, partsTable.parts as never).length, `${where} names ${n}, which leads to no part`);
}

test('part numbers: the manual and the CAD call the outer thigh covers differently', () => {
  assert.deepEqual(partsIn('Two covers look alike: 600_07C and 600_04C.', partsTable.parts as never).map((p) => p.name), ['ASV1_600_14C', 'ASV1_600_04C']);
});

test('guides: stages and tasks have unique ids, and link into the manual', () => {
  for (const g of [BEFORE, AFTER]) {
    assert.equal(new Set(g.stages.map((s) => s.id)).size, g.stages.length);
    for (const s of g.stages) {
      assert.equal(new Set(s.tasks.map((t) => t.id)).size, s.tasks.length, s.id);
      assert.ok(s.pages.length, `${g.id}/${s.id} names no page of the manual`);
      for (const p of s.pages) assert.match(p.path, /^\d\/[a-z0-9/#-]+$/, `${g.id}/${s.id}`);
    }
  }
});

test('guides: every part, bolt and cable of a scene exists', () => {
  for (const { at, s } of stages) {
    const { solid, light = [], apart = {}, tags = [], frame = [], bolts = [], cables = [] } = s.scene;
    for (const n of [...(Array.isArray(solid) ? solid : []), ...light, ...Object.keys(apart), ...tags.map((t) => t[0]), ...frame, ...s.tasks.flatMap((t) => t.light ?? [])]) assert.ok(names.has(n), `${at}: no part ${n}`);
    for (const [step, name] of bolts) assert.ok(steps.get(step)?.fastenerGroups.some((g) => g.name === name && g.cad.length), `${at}: no ${name} in ${step}`);
    for (const c of cables) assert.ok(cableById(c), `${at}: no cable ${c}`);
  }
});

test('step help: belongs to real steps and names real parts', () => {
  assert.ok(STEP_HELP.size > 40);
  for (const [id, list] of STEP_HELP) {
    assert.ok(steps.has(id), `no step ${id}`);
    assert.ok(list.length, id);
    for (const a of list) named(a.text, id);
  }
});

test('texts: named parts exist, no em dashes', () => {
  const say = (a: Advice[] = []) => a.map((x) => x.text);
  const texts = [
    ...stages.flatMap(({ at, s }) => [s.title, s.lede, ...say(s.advice), ...s.tasks.flatMap((t) => [t.text, t.detail ?? '']), ...(s.facts ?? []).flat()].map((t) => [at, t])),
    ...[...STEP_HELP].flatMap(([id, l]) => say(l).map((t) => [id, t])),
  ];
  for (const [at, t] of texts) { named(t, at); assert.doesNotMatch(t, /\u2014/, `${at}: ${t}`); }
});

test('hex keys: every bolt in the CAD that a step asks for has a key', () => {
  assert.deepEqual(HEX_KEYS.map((k) => k.mm), [2, 2.5, 3, 4, 5]);
  for (const s of steps.values()) for (const g of s.fastenerGroups) {
    const b = boltNamed(g.name);
    if (b) assert.ok(keyFor(b), `${s.id}: no key for ${g.name}`);
  }
  assert.deepEqual(boltOf('M4 x 14mm DIN 7991', [0.014, 0.008, 0.008]), { thread: 4, length: 14, head: 'Flat' });
  assert.equal(boltOf('M4 heat-set insert', [0.005, 0.005, 0.005]), null);
});

test('threadlocker: every bolt group says yes, no or partly', () => {
  for (const s of steps.values()) for (const g of s.fastenerGroups) assert.ok(g.lock === undefined || g.lock === null || ['yes', 'no', 'part'].includes(g.lock), `${s.id}: ${g.lock}`);
  // Taken from the manual's own lines, so some steps have it and some do not.
  const all = [...steps.values()].flatMap((s) => s.fastenerGroups.map((g) => g.lock));
  assert.ok(all.includes('yes'));
});

test('addresses: sections, modules and steps open where they say', () => {
  const isModule = (id: string) => LESSONS.some((l) => l.id === id);
  assert.equal(route(undefined, isModule), null);
  assert.equal(route('nonsense', isModule), null);
  assert.deepEqual(route('left-leg/03', isModule), { section: 'steps', at: 'left-leg/03' });
  assert.deepEqual(route('kit/left-leg', isModule), { section: 'kit', at: 'left-leg' });
  for (const s of SECTIONS) assert.deepEqual(route(s.id, isModule), { section: s.id, at: undefined });
  assert.ok(!SECTIONS.some((s) => isModule(s.id)), 'a section and a module share a name');
});
