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

test('GLB has a valid header and JSON and binary chunks', async () => {
  const { buildGlb } = await import('../src/lib/gltf.js');
  const result = buildGlb([triangle]);
  const view = new DataView(result.buffer, result.byteOffset, result.byteLength);
  assert.equal(view.getUint32(0, true), 0x46546c67);
  assert.equal(view.getUint32(4, true), 2);
  assert.equal(view.getUint32(8, true), result.length);
  const jsonSize = view.getUint32(12, true);
  assert.equal(jsonSize % 4, 0);
  assert.equal(view.getUint32(16, true), 0x4e4f534a);
  const doc = JSON.parse(new TextDecoder().decode(result.subarray(20, 20 + jsonSize)).trim());
  assert.equal(doc.asset.version, '2.0');
  assert.equal(doc.buffers[0].uri, undefined);
  const binStart = 20 + jsonSize;
  assert.equal(view.getUint32(binStart + 4, true), 0x004e4942);
  assert.equal(view.getUint32(binStart, true), doc.buffers[0].byteLength);
  assert.equal(binStart + 8 + doc.buffers[0].byteLength, result.length);
});

test('glTF export normalizes vectors and gives zero normals a safe unit fallback', () => {
  const doc = JSON.parse(buildGltf([{ ...triangle, normals: [0,0,0, 0,0,2, 0,3,0] }]));
  const bytes = Buffer.from(doc.buffers[0].uri.split(',')[1], 'base64');
  const attr = doc.accessors[doc.meshes[0].primitives[0].attributes.NORMAL];
  const view = doc.bufferViews[attr.bufferView];
  const normals = Array.from({ length: 9 }, (_, i) => bytes.readFloatLE(view.byteOffset + i * 4));
  assert.deepEqual(normals, [0,1,0, 0,0,1, 0,1,0]);
});
