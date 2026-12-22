// The costumes, cut on the shipped CAD in Node: they must cover what they claim to cover, stay
// above the soles, and stay light enough for a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from 'three';
import table from '../public/robot/parts.json' with { type: 'json' };
import { RobotRig } from '../src/robot/rig.ts';
import type { RobotModel } from '../src/robot/robot-model.ts';
import { SKINS, skinFrom, viewHash, wornIn } from '../src/skins/catalog.ts';
import { Costume, Loose } from '../src/skins/costume.ts';
import { radiusAt, type Fit } from '../src/skins/fit.ts';
import { dressDinosaur } from '../src/skins/dinosaur.ts';
import { dressMechanic } from '../src/skins/mechanic.ts';
import { dressSanta } from '../src/skins/santa.ts';
import { dressSnowman } from '../src/skins/snowman.ts';
import { dressTree } from '../src/skins/tree.ts';

// The fabrics draw their textures on canvases; the shapes under test do not depend on them.
const context = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
(globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };

await MeshoptDecoder.ready;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/robot/asimov-cad.glb');

function robot(): RobotModel {
  const rig = new RobotRig(), meshes = new Map<string, Mesh>(), byBody = new Map<string, any[]>();
  for (const p of table.parts) byBody.set(p.body, [...(byBody.get(p.body) ?? []), p]);
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m) continue;
    const prim = m.listPrimitives()[0], pos = prim.getAttribute('POSITION')!, g = new BufferGeometry();
    const flat = new Float32Array(pos.getCount() * 3), e: number[] = [];
    for (let i = 0; i < pos.getCount(); i++) flat.set(pos.getElement(i, e), 3 * i);
    g.setAttribute('position', new BufferAttribute(flat, 3));
    g.setIndex(new BufferAttribute(Uint32Array.from(prim.getIndices()!.getArray()!), 1));
    const mesh = new Mesh(g);
    new Matrix4().fromArray(node.getMatrix()).decompose(mesh.position, mesh.quaternion, mesh.scale);
    rig.body(m.getName().split('|')[0]).content.add(mesh);
    meshes.set(m.getName(), mesh);
  }
  return { rig, meshes, byBody } as unknown as RobotModel;
}

const model = robot();
class Checked extends Costume {
  readonly fits: { body: string; fit: Fit; points: number[]; from: number; to: number }[] = [];
  override fit(...[body, f, opts]: Parameters<Costume['fit']>): Fit {
    const fit = super.fit(body, f, opts);
    this.fits.push({ body, fit, points: this.surface(body), from: opts.from, to: opts.to });
    return fit;
  }
  override shell(body: string, on: string, fit: Fit, from: number, to: number): Fit {
    const a = model.rig.body(body).content, b = model.rig.body(on).content;
    a.updateWorldMatrix(true, false);
    b.updateWorldMatrix(true, false);
    const m = b.matrixWorld.clone().invert().multiply(a.matrixWorld), v = new Vector3(), local = this.surface(body);
    const points: number[] = [];
    for (let i = 0; i < local.length; i += 3) { v.set(local[i], local[i + 1], local[i + 2]).applyMatrix4(m); points.push(v.x, v.y, v.z); }
    this.fits.push({ body: `${body} in a free shape on ${on}`, fit, points, from, to });
    return fit;
  }
}
const cut = (dress: (c: Costume) => Generator<void>) => {
  const c = new Checked(model, { time: { value: 0 }, twinkle: { value: 1 } });
  for (const _ of dress(c));
  return c;
};
const costumes = { santa: cut(dressSanta), tree: cut(dressTree), snowman: cut(dressSnowman), dinosaur: cut(dressDinosaur), mechanic: cut(dressMechanic) };

for (const s of SKINS) {
  const c = costumes[s.id];

  test(`${s.label}: every fitted garment encloses the robot surface it covers`, () => {
    assert.ok(c.fits.length > 10);
    const d = new Vector3();
    for (const { body, fit, points, from, to } of c.fits) {
      let checked = 0, worst = Infinity;
      for (let i = 0; i < points.length; i += 3) {
        d.set(points[i], points[i + 1], points[i + 2]).sub(fit.frame.origin);
        const t = d.dot(fit.frame.u);
        if (t < from || t > to) continue;
        const x = d.dot(fit.frame.a), y = d.dot(fit.frame.b);
        worst = Math.min(worst, radiusAt(fit, t, Math.atan2(y, x)) - Math.hypot(x, y));
        checked++;
      }
      assert.ok(checked > 100, `${body}: only ${checked} surface points in the garment's range`);
      assert.ok(worst > 0, `${body}: the robot pokes ${(-1000 * worst).toFixed(1)} mm through`);
    }
  });

  test(`${s.label}: nothing reaches below the soles, all geometry is finite and within budget`, () => {
    let bytes = 0, triangles = 0;
    const v = new Vector3(), m = new Matrix4();
    const soles = table.parts.filter((p) => p.body === 'left_ankle_roll_link').reduce((z, p) => Math.min(z, p.center[2] - p.size[2] / 2), 0);
    for (const piece of c.pieces) piece.traverse((o: Object3D) => {
      const g = (o as Mesh).geometry;
      if (!g) return;
      const pos = g.getAttribute('position'), n = o instanceof InstancedMesh ? o.count : 1;
      for (const a of Object.values(g.attributes)) bytes += (a.array as Float32Array).byteLength;
      if (g.index) bytes += (g.index.array as Uint32Array).byteLength;
      triangles += ((g.index?.count ?? 0) / 3) * n;
      for (let k = 0; k < n; k++) {
        if (o instanceof InstancedMesh) o.getMatrixAt(k, m); else m.identity();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          if (!Number.isFinite(v.x + v.y + v.z)) assert.fail(`${piece.name}: broken vertex`);
          if (piece.name.includes('ankle_roll') && v.z < soles - 0.0015) assert.fail(`${piece.name}: ${(1000 * (soles - v.z)).toFixed(1)} mm below the sole`);
        }
      }
    });
    console.log(`${s.id}: ${Math.round(triangles)} triangles, ${(bytes / 1e6).toFixed(1)} MB, ${c.pieces.length} pieces`);
    assert.ok(triangles < 260_000, `${triangles} triangles`);
    assert.ok(bytes < 16e6, `${(bytes / 1e6).toFixed(1)} MB`);
  });
}

test('no closed piece is inside out', () => {
  // Signed volume of every connected surface that closes on itself. Single hairs, sheets and
  // linings are open and say nothing.
  for (const [id, c] of Object.entries(costumes)) {
    let closed = 0;
    for (const piece of c.pieces) piece.traverse((o: Object3D) => {
      const g = (o as Mesh).geometry;
      if (!g?.index || o instanceof InstancedMesh) return;
      const pos = g.getAttribute('position'), idx = g.index.array, parent = Int32Array.from({ length: pos.count }, (_, i) => i);
      const find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
      for (let i = 0; i < idx.length; i += 3) for (const j of [1, 2]) parent[find(idx[i + j])] = find(idx[i]);
      const parts = new Map<number, number[]>();
      for (let i = 0; i < idx.length; i += 3) { const k = find(idx[i]); if (!parts.has(k)) parts.set(k, []); parts.get(k)!.push(i); }
      const p = [new Vector3(), new Vector3(), new Vector3()], centre = new Vector3(), area = new Vector3();
      for (const tris of parts.values()) {
        if (tris.length < 24) continue;
        centre.set(0, 0, 0); area.set(0, 0, 0);
        let volume = 0, total = 0;
        const load = (i: number) => p.forEach((v, j) => v.fromBufferAttribute(pos, idx[i + j]).sub(centre));
        for (const i of tris) { load(i); for (const v of p) area.add(v); }
        centre.copy(area).divideScalar(3 * tris.length); area.set(0, 0, 0);
        for (const i of tris) {
          load(i);
          volume += p[0].dot(p[1].clone().cross(p[2])) / 6;
          const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).multiplyScalar(0.5);
          area.add(n); total += n.length();
        }
        // The area vectors of a closed surface cancel out; cloth with a turned-in edge nearly does.
        if (area.length() > 0.02 * total) continue;
        closed++;
        assert.ok(volume > 0, `${id}, ${piece.name}: a piece at ${centre.toArray().map((x) => x.toFixed(3))} is inside out`);
      }
    });
    assert.ok(closed > 20, `${id}: only ${closed} closed pieces found`);
  }
});

test('a loose piece lags behind a push, then settles, and ignores a jump cut', () => {
  const l = new Loose(new Vector3());
  model.rig.body('waist_yaw_link').content.add(l.group);
  const root = model.rig.body('waist_yaw_link').content;
  const at = (x: number) => { root.position.x = x; root.updateWorldMatrix(true, true); l.update(1 / 60); };
  let x = 0;
  for (let i = 0; i < 12; i++) at(x);
  for (let i = 0; i < 6; i++) at((x += 0.012 * (i + 1) / 6));
  assert.ok(l.lag.x < -0.001, `lag ${l.lag.x}`);
  for (let i = 0; i < 240; i++) at(x);
  assert.ok(l.lag.length() < 1e-3, `settled at ${l.lag.length()}`);
  at(x + 1);
  at(x + 1);
  assert.ok(l.lag.length() < 1e-3, 'a reset is not a push');
});

test('skins are named in the address only where they are worn', () => {
  assert.equal(skinFrom('santa'), 'santa');
  assert.equal(skinFrom('leg'), null);
  assert.equal(skinFrom(undefined), null);
  assert.equal(viewHash('explore', undefined, null), '');
  assert.equal(viewHash('explore', undefined, 'tree'), '#explore/tree');
  assert.equal(viewHash('test', undefined, 'santa'), '#test/santa');
  assert.equal(viewHash('build', 'leg-3', 'santa'), '#build/leg-3');
  assert.deepEqual(['explore', 'build', 'understand', 'test', 'watch'].filter(wornIn), ['explore', 'test']);
});
