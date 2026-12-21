import test from 'node:test';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { buildGlb } from '../src/lib/gltf.js';
import { PRIMITIVES } from '../src/lib/primitives.js';

test('all built-in shapes export to validator-clean GLB files', async () => {
  for (const [name, shape] of Object.entries(PRIMITIVES)) {
    const geometry = shape.build();
    geometry.computeVertexNormals();
    const item = {
      name,
      positions: Array.from(geometry.attributes.position.array),
      normals: Array.from(geometry.attributes.normal.array),
      indices: Array.from(geometry.index.array),
    };
    const report = await validator.validateBytes(buildGlb([item]), { uri: 'model.glb', maxIssues: 5 });
    assert.equal(report.issues.numErrors, 0, `${name}: ${JSON.stringify(report.issues.messages)}`);
    geometry.dispose();
  }
});
