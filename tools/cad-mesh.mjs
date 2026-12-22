// The shipped robot mesh in Node: every part's triangles in its body frame, in metres.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';

/** @returns {Promise<{ parts: any[], points: (i: number) => Float64Array }>} `points(i)`: x, y, z of every triangle corner of part i. */
export async function loadCad() {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/robot/asimov-cad.glb');
  const { parts } = JSON.parse(readFileSync('public/robot/parts.json', 'utf8'));
  const meshes = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const prim = mesh.listPrimitives()[0], pos = prim.getAttribute('POSITION');
    // Mesh nodes hang directly under their body and only carry the dequantisation transform.
    const m = new Matrix4().fromArray(node.getMatrix()), v = new Vector3(), e = [];
    const flat = new Float64Array(pos.getCount() * 3);
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, e); v.fromArray(e).applyMatrix4(m).toArray(flat, 3 * i); }
    meshes.set(mesh.getName(), { flat, index: prim.getIndices().getArray() });
  }
  return {
    parts,
    points(i) {
      const { mesh, start, count } = parts[i].range;
      const { flat, index } = meshes.get(mesh);
      const out = new Float64Array(count * 3);
      for (let k = 0; k < count; k++) out.set(flat.subarray(3 * index[start + k], 3 * index[start + k] + 3), 3 * k);
      return out;
    },
  };
}
