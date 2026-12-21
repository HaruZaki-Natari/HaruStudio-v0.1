import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProjectFile } from '../src/lib/project-file.js';
const object = { geometry: {data:{attributes:{position:{array:[0,0,0]}}}}, position:[0,0,0], rotation:[0,0,0], scale:[1,1,1], color:0, roughness:.5, metalness:0 };
const project = { version:1, objects:[object], clips:[['R6', {rig:'R6',keyframes:[]}]] };
test('opens a valid backup without changing its project data', () => {
  assert.deepEqual(parseProjectFile(JSON.stringify(project)), project);
});
test('rejects malformed geometry, vectors, clips and unsupported versions', () => {
  assert.throws(() => parseProjectFile('{bad'));
  assert.throws(() => parseProjectFile(JSON.stringify({...project, version:2})));
  assert.throws(() => parseProjectFile(JSON.stringify({...project, objects:[{...object, position:[null,0,0]}]})));
  assert.throws(() => parseProjectFile(JSON.stringify({...project, clips:[['R6',{rig:'R15',keyframes:[]}]]})));
});
