import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Viewer } from '../src/app/viewer.js';

function makeViewer() {
  return Object.assign(Object.create(Viewer.prototype), {
    objects: [], modelRoot: new THREE.Group(), objectCounter: 0, history: [], redoHistory: [],
    callbacks: {}, selected: null, mode: 'object',
    updateSelectionBox() {}, select(id) { this.selected = this.objects.find((mesh) => mesh.userData.id === id); },
  });
}

test('project round trip preserves sculpted geometry, transform, material and visibility', () => {
  const viewer = makeViewer();
  const geometry = new THREE.BoxGeometry();
  geometry.attributes.position.setX(0, 9);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xff0088, roughness: 0.2, metalness: 0.3 }));
  mesh.name = 'Sculpt'; mesh.userData.kind = 'box'; mesh.position.set(1, 2, 3); mesh.visible = false;
  viewer.objects.push(mesh); viewer.modelRoot.add(mesh);
  const data = JSON.parse(JSON.stringify(viewer.serializeProject()));
  viewer.restoreProject(data);
  assert.equal(viewer.objects[0].geometry.attributes.position.getX(0), 9);
  assert.deepEqual(viewer.objects[0].position.toArray(), [1, 2, 3]);
  assert.equal(viewer.objects[0].visible, false);
  assert.equal(viewer.objects[0].material.color.getHex(), 0xff0088);
  assert.equal(viewer.objects[0].material.roughness, 0.2);
});

test('invalid project does not replace the active scene', () => {
  const viewer = makeViewer();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  viewer.objects.push(mesh); viewer.modelRoot.add(mesh);
  assert.throws(() => viewer.restoreProject([{ geometry: {} }]));
  assert.equal(viewer.objects[0], mesh);
});
