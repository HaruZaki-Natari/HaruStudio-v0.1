import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKeyframeSequenceRbxmx, eulerXYZMatrix, samplePose, validateClip } from '../src/lib/animation.js';
import { emptyPose, getRig } from '../src/lib/rigs.js';

test('R6 uses authentic part names with spaces', () => {
  const rig = getRig('R6');
  const names = rig.bones.map((bone) => bone.name);
  assert.ok(names.includes('Left Arm'));
  assert.ok(names.includes('Left Leg'));
  assert.equal(names.includes('LeftUpperArm'), false);
});

test('clip validation requires keyframes', () => {
  const result = validateClip({ name: 'Empty', rig: 'R15', loop: true, duration: 1, keyframes: [] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /keyframe/);
});

test('KeyframeSequence contains nested poses and CFrame data', () => {
  const rig = getRig('R15');
  const pose = emptyPose(rig);
  pose.LeftUpperArm = [0, 90, 0];
  const xml = buildKeyframeSequenceRbxmx({
    name: 'Wave <Test>',
    rig: 'R15',
    loop: true,
    duration: 1,
    keyframes: [{ time: 0, pose }, { time: 1, pose: emptyPose(rig) }],
  });
  assert.match(xml, /<Item class="KeyframeSequence"/);
  assert.match(xml, /Wave &lt;Test&gt;/);
  assert.match(xml, /<Item class="Pose"/);
  assert.match(xml, /<string name="Name">LeftUpperArm<\/string>/);
  assert.match(xml, /<string name="Name">LeftHand<\/string>/);
  assert.match(xml, /<CoordinateFrame name="CFrame">/);
  assert.equal((xml.match(/<Item class="Keyframe"/g) ?? []).length, 2);
});

test('samplePose interpolates between keyframes', () => {
  const rig = getRig('R15');
  const a = emptyPose(rig);
  const b = emptyPose(rig);
  b.Head = [0, 90, 0];
  const sampled = samplePose(
    { rig: 'R15', keyframes: [{ time: 0, pose: a }, { time: 1, pose: b }] },
    0.5,
  );
  assert.ok(Math.abs(sampled.Head[1] - 45) < 1e-6);
});

test('Euler XYZ matrix matches a 90 degree Y rotation', () => {
  const matrix = eulerXYZMatrix([0, 90, 0]);
  assert.ok(Math.abs(matrix[0] - 0) < 1e-9);
  assert.ok(Math.abs(matrix[2] - 1) < 1e-9);
  assert.ok(Math.abs(matrix[6] + 1) < 1e-9);
});
