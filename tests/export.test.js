import test from 'node:test';
import assert from 'node:assert/strict';
import { buildObj } from '../src/lib/obj.js';
import { buildGltf } from '../src/lib/gltf.js';
import { validateModel } from '../src/lib/validate.js';

const triangle = {
  name: 'Tri <One>',
  positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
  normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
  indices: [0, 1, 2],
  color: [0.9, 0.2, 0.4],
  metallic: 0.1,
  roughness: 0.4,
};

test('OBJ exports vertices, normals, one face and MTL material', () => {
  const { obj, mtl } = buildObj([triangle]);
  assert.match(obj, /^o Tri_One$/m);
  assert.equal((obj.match(/^v /gm) ?? []).length, 3);
  assert.equal((obj.match(/^vn /gm) ?? []).length, 3);
  assert.match(obj, /^f 1\/\/1 2\/\/2 3\/\/3$/m);
  assert.match(mtl, /newmtl mat_Tri_One$/m);
  assert.match(mtl, /Kd 0\.9 0\.2 0\.4/);
});

test('glTF embeds valid binary buffers and accessor bounds', () => {
  const text = buildGltf([triangle]);
  const doc = JSON.parse(text);
  assert.equal(doc.asset.version, '2.0');
  assert.equal(doc.meshes.length, 1);
  assert.equal(doc.nodes.length, 1);
  assert.deepEqual(doc.accessors[0].min, [0, 0, 0]);
  assert.deepEqual(doc.accessors[0].max, [1, 1, 0]);
  const prefix = 'data:application/octet-stream;base64,';
  assert.ok(doc.buffers[0].uri.startsWith(prefix));
  const binary = Buffer.from(doc.buffers[0].uri.slice(prefix.length), 'base64');
  assert.equal(binary.length, doc.buffers[0].byteLength);
  assert.ok(binary.length >= 3 * 12 + 3 * 12 + 3 * 4);
});

test('validation reports bad indices and oversized meshes', () => {
  const bad = validateModel([{ ...triangle, indices: [0, 1, 9] }]);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /นอกช่วง vertex/);

  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i < 20001; i += 1) {
    positions.push(i, 0, 0, i + 1, 0, 0, i, 1, 0);
    normals.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    indices.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  const oversized = validateModel([{ name: 'Huge', positions, normals, indices }]);
  assert.equal(oversized.ok, true);
  assert.equal(oversized.robloxReady, false);
  assert.match(oversized.warnings.join(' '), /เกิน limit/);
});
