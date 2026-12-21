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
test('rejects invalid group references before replacing a project', () => {
  assert.throws(() => parseProjectFile(JSON.stringify({ ...project, objects: [{ ...object, groupId: 'missing' }] })));
  assert.throws(() => parseProjectFile(JSON.stringify({ ...project, groups: [{ id: 'g', name: 'Group', position: [0,0,0], rotation: [0,0,0], scale: [2,1,1] }] })));
});
test('dirty detection ignores generated geometry IDs and timestamps but detects edits', async () => {
  const { projectContentFingerprint } = await import('../src/lib/project-file.js');
  const first = { ...project, updated: 'old', objects: [{ ...object, geometry: { ...object.geometry, uuid: 'a' } }] };
  const second = { ...first, updated: 'new', objects: [{ ...first.objects[0], geometry: { ...first.objects[0].geometry, uuid: 'b' } }] };
  assert.equal(projectContentFingerprint(first), projectContentFingerprint(second));
  second.objects[0].position = [1, 0, 0];
  assert.notEqual(projectContentFingerprint(first), projectContentFingerprint(second));
});
