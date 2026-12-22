// The documented assembly data behind BUILD: every left-leg step is present in order, every
// CAD part a step names exists, and fastener counts are reported as written in the docs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import lessons from '../src/data/lessons.json' with { type: 'json' };
import parts from '../public/robot/parts.json' with { type: 'json' };

const L = (lessons as unknown as { lessons: { id: string; steps: { id: string; n: number; parts: number[]; fastenerGroups: { docsCount: number | null; cad: number[]; status: string }[]; requires: string[] }[]; prepared: number[] }[] }).lessons;
const P = (parts as unknown as { parts: { i: number; module: string }[] }).parts;

test('six modules, left leg has the 14 documented steps in order', () => {
  assert.deepEqual(L.map((l) => l.id), ['left-leg', 'right-leg', 'pelvis', 'left-arm', 'right-arm', 'torso']);
  const leg = L[0];
  assert.equal(leg.steps.length, 14);
  leg.steps.forEach((s, k) => assert.equal(s.n, k + 1));
  for (let k = 1; k < leg.steps.length; k++) assert.ok(leg.steps[k].requires.includes(leg.steps[k - 1].id));
});

test('left-leg steps reference real left-leg CAD parts only', () => {
  for (const s of L[0].steps) {
    for (const i of s.parts) assert.ok(P[i], `missing part ${i}`);
    for (const g of s.fastenerGroups) for (const i of g.cad) assert.ok(P[i], `missing fastener ${i}`);
  }
  const modules = new Set(L[0].steps.flatMap((s) => s.parts).map((i) => P[i].module));
  assert.ok([...modules].every((m) => m === 'ASV1_600' || m === 'Asimov_1'), [...modules].join(','));
});

test('fastener groups marked matched have exactly the documented count in the CAD', () => {
  for (const l of L) for (const s of l.steps) for (const g of s.fastenerGroups) {
    if (g.status === 'matched') assert.equal(g.cad.length, g.docsCount, `${s.id}`);
  }
});

const all = L as unknown as { id: string; steps: { id: string; url: string; parts: number[]; items: { name: string }[]; tools: { name: string; for: string[] }[]; carried: { text: string; url: string | null }[]; fastenerGroups: { name: string; cad: number[]; status: string }[] }[]; prepared: number[]; unplaced: number[] }[];
const C = (parts as unknown as { parts: { center: number[]; partNumber: string | null }[] }).parts;

test('every CAD part belongs to exactly one documented step', () => {
  const seen = new Map<number, string>();
  for (const l of all) {
    assert.deepEqual(l.unplaced, [], `${l.id} has parts no step places`);
    const own = [...l.steps.flatMap((s) => [...s.parts, ...s.fastenerGroups.flatMap((g) => g.cad)]), ...l.prepared];
    for (const i of own) { assert.ok(!seen.has(i), `part ${i} in ${l.id} and ${seen.get(i)}`); seen.set(i, l.id); }
  }
  assert.equal(seen.size, C.length);
});

test('all steps link to the current manual', () => {
  for (const l of all) for (const s of l.steps) assert.match(s.url, /^https:\/\/docs\.asimov\.inc\/asimov\/1\/build\/assembly-steps\/.+\/step-\d+$/);
});

test('the toe and heel bolts go in with the shoe (step 12), not with the sole (step 11)', () => {
  for (const leg of ['left-leg', 'right-leg']) {
    const sole = (n: string) => all.find((l) => l.id === leg)!.steps.find((s) => s.id === `${leg}/${n}`)!.fastenerGroups.find((g) => g.name === 'M4x16 Flat bolt')!.cad.map((i) => C[i].center);
    const ends = (list: number[][]) => list.filter(([x, y]) => Math.abs(y) < 0.003 && (x < 0 || x > 0.1)).length;
    assert.equal(sole('11').length, 9);
    assert.equal(ends(sole('11')), 0);
    assert.equal(sole('12').length, 6);
    assert.equal(ends(sole('12')), 2);
    assert.ok(all.find((l) => l.id === leg)!.steps[11].items.some((x) => x.name === 'Shoe'));
  }
});

test('the units prepared first arrive whole, with a link to their page', () => {
  const step = (id: string) => all.flatMap((l) => l.steps).find((s) => s.id === id)!;
  for (const [id, part] of [['torso/07', 'ASV1_100_15X'], ['torso/08', 'ASV1_700_09X'], ['torso/10', 'ASV1_100_11X']]) {
    assert.ok(step(id).parts.some((i) => C[i].partNumber === part), `${part} in ${id}`);
    assert.ok(step(id).carried.some((c) => c.url?.includes('/assembly-preparations/')), `${id} links its unit`);
  }
});
