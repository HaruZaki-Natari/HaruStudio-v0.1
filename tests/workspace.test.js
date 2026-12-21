import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Viewer } from '../src/app/viewer.js';
import { PRIMITIVES } from '../src/lib/primitives.js';

test('every library shape has indexed editable geometry within mesh budget', () => {
  assert.ok(Object.keys(PRIMITIVES).length >= 20);
  for (const [name, shape] of Object.entries(PRIMITIVES)) {
    const geometry = shape.build();
    assert.ok(geometry.index, `${name} is indexed for sculpting`);
    assert.ok(geometry.attributes.position.count > 50, `${name} has enough vertices`);
    assert.ok(geometry.index.count / 3 <= 20_000, `${name} is within triangle budget`);
    geometry.dispose();
  }
});

test('movement follows current yaw and does not change camera angle', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { yaw: Math.PI / 2, target: new THREE.Vector3(), distance: 5 },
    moveInput: { x: 0, y: -1 }, updateCamera() {},
  });
  viewer.updateMovement(.05);
  assert.ok(viewer.orbit.target.x < 0);
  assert.ok(Math.abs(viewer.orbit.target.z) < 1e-9);
  assert.equal(viewer.orbit.yaw, Math.PI / 2);
});

test('lifting one finger during multi-touch continues orbit without picking', () => {
  let picked = false;
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    pointers: new Map([[1, {x: 10, y: 20}], [2, {x: 30, y: 40}]]),
    gesture: { type: 'multi' }, mode: 'object', ring: { visible: false },
    renderer: { domElement: { releasePointerCapture() {} } },
    raycastModel() { picked = true; }, select() {},
  });
  viewer.onPointerUp({ type: 'pointerup', pointerId: 2, clientX: 30, clientY: 40 });
  assert.equal(viewer.gesture.type, 'orbit');
  assert.equal(viewer.gesture.moved, true);
  viewer.onPointerUp({ type: 'pointerup', pointerId: 1, clientX: 10, clientY: 20 });
  assert.equal(picked, false);
  assert.equal(viewer.gesture, null);
});
