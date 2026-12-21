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
    orbit: { yaw: Math.PI / 2, pitch: 0, target: new THREE.Vector3(), distance: 5 },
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


test('flying backwards while looking down rises', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { yaw: 0, pitch: Math.PI / 4, target: new THREE.Vector3(), distance: 5 },
    moveInput: { x: 0, y: 1 }, updateCamera() {},
  });
  viewer.updateMovement(.05);
  assert.ok(viewer.orbit.target.y > 0);
  assert.ok(viewer.orbit.target.z > 0);
});

test('vertical look turns in place and dragging down looks down', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { yaw: 0, pitch: 0, target: new THREE.Vector3(0, 0, -5), distance: 5 },
    camera: new THREE.PerspectiveCamera(),
  });
  viewer.updateCamera();
  const position = viewer.camera.position.clone();
  viewer.lookBy(0, 20, .006);
  assert.ok(viewer.orbit.target.y < 0);
  assert.ok(viewer.camera.position.distanceTo(position) < 1e-9);
});

test('new primitives appear at the center of the current view', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { target: new THREE.Vector3(3, 4, -7) },
    objects: [], objectCounter: 0, modelRoot: new THREE.Group(), callbacks: {},
    select() {}, getStats() { return {}; },
  });
  const mesh = viewer.addPrimitive('box');
  assert.deepEqual(mesh.position.toArray(), [3, 4, -7]);
  mesh.geometry.dispose(); mesh.material.dispose();
});

test('particle effect validates, previews, persists and can be removed', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { target: new THREE.Vector3() }, objects: [], objectCounter: 0,
    modelRoot: new THREE.Group(), callbacks: {}, select() {}, getStats() { return {}; },
    updateSelectionBox() {},
  });
  const mesh = viewer.addPrimitive('box');
  const effect = { rate: 30, lifetime: 2, speed: 5, size: 1, transparency: 0, spread: 0, accelerationY: 0, color: '#ff80aa', texture: '' };
  viewer.setParticleEffect(mesh, effect);
  assert.ok(mesh.userData.particlePreview);
  viewer.updateParticlePreviews(.1);
  const saved = viewer.serializeProject();
  assert.deepEqual(saved[0].particleEffect, effect);
  assert.throws(() => viewer.setParticleEffect(mesh, { ...effect, rate: 999 }), /Rate/);
  assert.deepEqual(mesh.userData.particleEffect, effect);
  viewer.restoreProject(saved);
  assert.deepEqual(viewer.objects[0].userData.particleEffect, effect);
  assert.ok(viewer.objects[0].userData.particlePreview);
  viewer.setParticleEffect(viewer.objects[0], null);
  assert.equal(viewer.objects[0].userData.particleEffect, undefined);
});

test('lighting updates shadow settings and sunlight follows the view target', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { target: new THREE.Vector3(10, 0, -5) }, scene: new THREE.Scene(),
    renderer: { shadowMap: {}, toneMappingExposure: 1 },
    environmentKey: new THREE.DirectionalLight(),
    environmentHemi: new THREE.HemisphereLight(),
    environmentFill: new THREE.DirectionalLight(), environmentRim: new THREE.DirectionalLight(),
  });
  viewer.setEnvironment({ time: 12, shadowsEnabled: true, shadowStrength: .4, shadowQuality: 512 });
  assert.equal(viewer.renderer.shadowMap.enabled, true);
  assert.equal(viewer.environmentKey.shadow.intensity, .4);
  assert.equal(viewer.environmentKey.shadow.mapSize.x, 512);
  assert.deepEqual(viewer.environmentKey.target.position.toArray(), [10, 0, -5]);
  viewer.setEnvironment({ ...viewer.environment, shadowsEnabled: false, time: 0 });
  assert.equal(viewer.renderer.shadowMap.enabled, false);
  assert.ok(viewer.environmentKey.intensity < 1);
});

test('transform handles attach in object mode and edits undo and redo', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { target: new THREE.Vector3() }, objects: [], objectCounter: 0,
    modelRoot: new THREE.Group(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    mode: 'object', history: [], redoHistory: [], historyLimit: 24,
    callbacks: {}, updateSelectionBox() {}, getStats() { return {}; },
  });
  viewer.setupTransformControls();
  const mesh = viewer.addPrimitive('box');
  viewer.setTransformMode('translate');
  assert.equal(viewer.transformControls.object, mesh);
  viewer.transformControls.dispatchEvent({ type: 'mouseDown' });
  mesh.position.x = 3;
  viewer.transformControls.dispatchEvent({ type: 'mouseUp' });
  assert.equal(viewer.canUndo(), true);
  viewer.undo(); assert.equal(mesh.position.x, 0);
  viewer.redo(); assert.equal(mesh.position.x, 3);
  viewer.setTransformMode('select');
  assert.equal(viewer.transformControls.object, undefined);
});

test('groups preserve individual geometry, transform together, save, reload and ungroup', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    orbit: { target: new THREE.Vector3() }, objects: [], groups: [], objectCounter: 0,
    modelRoot: new THREE.Group(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    mode: 'object', history: [], redoHistory: [], historyLimit: 24, callbacks: {},
    updateSelectionBox() {}, getStats() { return {}; },
  });
  viewer.setupTransformControls();
  const a = viewer.addPrimitive('box'); const b = viewer.addPrimitive('sphere');
  a.position.set(1, 0, 0); b.position.set(0, 0, 2);
  const group = viewer.createGroup([a.userData.id, b.userData.id]);
  group.position.set(3, 2, 1); group.rotation.y = Math.PI / 2;
  viewer.modelRoot.updateMatrixWorld(true);
  const before = viewer.objects.map((mesh) => mesh.getWorldPosition(new THREE.Vector3()));
  const objects = viewer.serializeProject(), groups = viewer.serializeGroups();
  assert.equal(groups.length, 1);
  assert.equal(objects[0].groupId, groups[0].id);
  viewer.restoreProject(objects, groups);
  viewer.modelRoot.updateMatrixWorld(true);
  viewer.objects.forEach((mesh, i) => assert.ok(mesh.getWorldPosition(new THREE.Vector3()).distanceTo(before[i]) < 1e-8));
  viewer.selectGroup(groups[0].id);
  assert.throws(() => viewer.setTransformMode('scale'));
  viewer.scaleSelectedGroup(1.1);
  assert.ok(Math.abs(viewer.selectedGroup.scale.x - 1.1) < 1e-9);
  viewer.undo();
  viewer.ungroupSelected();
  viewer.modelRoot.updateMatrixWorld(true);
  assert.equal(viewer.groups.length, 0);
  viewer.objects.forEach((mesh, i) => assert.ok(mesh.getWorldPosition(new THREE.Vector3()).distanceTo(before[i]) < 1e-8));
});

test('three-finger pan rebases safely when a finger is lifted', () => {
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    pointers: new Map(), gesture: null, mode: 'object', ring: { visible: false },
    orbit: { yaw: 0, pitch: 0, target: new THREE.Vector3(), distance: 5 },
    camera: new THREE.PerspectiveCamera(),
    renderer: { domElement: { setPointerCapture() {}, hasPointerCapture() { return false; } } },
    callbacks: {},
  });
  const evt = (id, x, y) => ({ type: 'pointerdown', pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });
  viewer.updateCamera();
  viewer.onPointerDown(evt(1, 10, 10)); viewer.onPointerDown(evt(2, 30, 10)); viewer.onPointerDown(evt(3, 20, 30));
  assert.equal(viewer.gesture.type, 'three-pan');
  viewer.onPointerMove(evt(1, 40, 10));
  assert.ok(viewer.orbit.target.x < 0);
  viewer.onPointerUp({ ...evt(3, 20, 30), type: 'pointerup' });
  assert.equal(viewer.gesture.type, 'multi');
  viewer.onPointerUp({ ...evt(2, 30, 10), type: 'pointercancel' });
  assert.equal(viewer.gesture.type, 'orbit');
  assert.equal(viewer.gesture.moved, true);
});
