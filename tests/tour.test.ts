// The guided tour, the song and the framing they rely on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import partsTable from '../public/robot/parts.json' with { type: 'json' };
import parade from '../src/simulation/scenarios/tour-parade.json' with { type: 'json' };
import { SONG, lineAt } from '../src/audio/song.ts';
import { fitShot, type FreeArea } from '../src/scene/fit.ts';
import { HOME, MAT } from '../src/scene/layout.ts';
import { runScenario, type Scenario } from '../src/simulation/scenario.ts';
import { mjToThree } from '../src/utils/frames.ts';
import { makeController } from './helpers/policy.ts';

const box = (cx: number, cy: number, cz: number, w: number, h: number, d: number) =>
  [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(cx + (x * w) / 2, cy + (y * h) / 2, cz + (z * d) / 2))));

test('fitShot: the subject fills the free part of the screen and stays inside it', () => {
  const robot = box(0, 0.62, 0, 0.5, 1.24, 0.4);
  const screens: [string, FreeArea][] = [
    ['1280x800', { w: 1.6, h: 1, top: 0.01, bottom: 0.22 }],
    ['390x844', { w: 0.462, h: 1, top: 0.1, bottom: 0.2 }],
    ['844x390', { w: 2.164, h: 1, top: 0.02, bottom: 0.32 }],
  ];
  for (const [name, free] of screens) {
    const shot = fitShot(robot, new Vector3(0.78, 0.2, 0.58), free, { floor: false });
    const cam = new PerspectiveCamera(shot.fov, free.w / free.h, 0.01, 50);
    cam.position.set(...shot.position);
    cam.lookAt(new Vector3(...shot.target));
    cam.updateMatrixWorld(true);
    const p = robot.map((v) => v.clone().project(cam));
    const x = p.map((v) => v.x), y = p.map((v) => v.y);
    const top = 1 - 2 * free.top!, bottom = -1 + 2 * free.bottom!;
    assert.ok(Math.max(...x) <= 1 && Math.min(...x) >= -1, `${name}: cut off at the side`);
    assert.ok(Math.max(...y) <= top + 1e-3 && Math.min(...y) >= bottom - 1e-3, `${name}: under a bar (${Math.min(...y).toFixed(3)} to ${Math.max(...y).toFixed(3)}, free ${bottom.toFixed(3)} to ${top.toFixed(3)})`);
    const fill = Math.max((Math.max(...y) - Math.min(...y)) / (top - bottom), (Math.max(...x) - Math.min(...x)) / 2);
    assert.ok(fill > 0.85, `${name}: fills only ${(fill * 100).toFixed(0)}%`);
  }
});

test('the parade: the policy walks its circle without falling, on the mat, for as long as it is shown', async () => {
  const ctrl = await makeController('mlp');
  // Four costumes of 2.8 s each, less than the scenario's 18 s.
  const shown = Math.ceil((4 * 2.8) / 0.02);
  assert.ok(shown < parade.ticks);
  let far = 0;
  await runScenario(ctrl, { ...(parade as unknown as Scenario), ticks: shown }, (r) => {
    assert.equal(r.tumbling, false, `fell at tick ${r.tick}`);
    const p = mjToThree([r.qpos[0], r.qpos[1], 0]);
    const x = p.x + HOME.x, z = p.z + HOME.z;
    assert.ok(x > MAT.minX + 0.2 && x < MAT.maxX - 0.2 && z > MAT.minZ + 0.2 && z < MAT.maxZ - 0.2, `off the mat at tick ${r.tick}`);
    far = Math.max(far, Math.hypot(p.x, p.z));
  });
  assert.ok(far > 0.8, `walked only ${far.toFixed(2)} m from its place`);
});

test('the tour: nine scenes, each named once, none longer than 16 s, a minute and a half in all', async () => {
  const lab = await import('../src/tour/lab-beats.ts'), build = await import('../src/tour/build-beats.ts');
  const tour = { ctx: { stage: { scene: { add() {} } }, robot: { parts: partsTable.parts }, wardrobe: { state: { value: { skin: null, dim: false, busy: false } } } }, reduce: false, visit: 0, caption() {} } as never;
  const beats = [build.robotBeat, build.kitBeat, build.assemblyBeat, build.cablesBeat, build.gantryBeat, lab.ankleBeat, lab.gripperBeat, lab.walkBeat, lab.skinsBeat].map((b) => b(tour));
  assert.equal(new Set(beats.map((b) => b.id)).size, 9);
  for (const b of beats) assert.ok(b.duration > 5 && b.duration <= 16, `${b.id}: ${b.duration} s`);
  const total = beats.reduce((n, b) => n + b.duration, 0);
  assert.ok(total > 85 && total < 100, `${total.toFixed(0)} s`);
});

test('the song: the file is there, its lines are in order and within its length', () => {
  const size = statSync(new URL(`../public/${SONG.file}`, import.meta.url)).size;
  assert.ok(size > 500_000 && size < 1_500_000, `${size} bytes`);
  SONG.lines.forEach(([t], k) => assert.ok(t >= (SONG.lines[k - 1]?.[0] ?? 0) && t < SONG.seconds, `line ${k + 1}`));
  assert.equal(lineAt(0), '');
  assert.equal(lineAt(SONG.lines[0][0] + 0.1), SONG.lines[0][1]);
  assert.ok(SONG.lines.every(([, t]) => !t.includes('\u2014')));
});

test('no page loads anything from another server on its own', () => {
  for (const f of ['src/audio/song.ts', 'src/ui/song-button.ts', 'src/build/kit-view.ts', 'src/build/cables.ts']) {
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /(fetch|load|Audio)\(\s*['"`]https?:/, f);
  }
});
