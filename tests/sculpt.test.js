import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBrushInPlace } from '../src/lib/sculpt.js';

function twoSidedStrip() {
  return {
    positions: new Float32Array([
      0.2, 0, 0,
      -0.2, 0, 0,
      0.2, 0, 0.3,
      -0.2, 0, 0.3,
    ]),
    normals: new Float32Array([
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
    ]),
    indices: [0, 1, 2, 2, 1, 3],
  };
}

test('clay brush moves vertices inside radius only', () => {
  const mesh = twoSidedStrip();
  const before = mesh.positions.slice();
  const count = applyBrushInPlace({
    ...mesh,
    center: [0.2, 0, 0],
    radius: 0.25,
    strength: 1,
    brush: 'clay',
    symmetryX: false,
  });
  assert.ok(count > 0);
  assert.ok(mesh.positions[1] > before[1]);
  assert.equal(mesh.positions[4], before[4]);
});

test('symmetry mirrors a stroke across local X', () => {
  const mesh = twoSidedStrip();
  applyBrushInPlace({
    ...mesh,
    center: [0.2, 0, 0],
    radius: 0.3,
    strength: 1,
    brush: 'clay',
    symmetryX: true,
  });
  assert.ok(mesh.positions[1] > 0);
  assert.ok(mesh.positions[4] > 0);
});

test('grab follows drag vector and respects strength', () => {
  const mesh = twoSidedStrip();
  applyBrushInPlace({
    ...mesh,
    center: [0.2, 0, 0],
    radius: 0.3,
    strength: 0.5,
    brush: 'grab',
    drag: [0, 0.4, 0],
  });
  assert.ok(mesh.positions[1] > 0);
  assert.ok(mesh.positions[1] < 0.4);
});

test('smooth reduces a simple bump', () => {
  const mesh = {
    positions: new Float32Array([
      0, 1, 0,
      -1, 0, 0,
      1, 0, 0,
      0, 0, -1,
      0, 0, 1,
    ]),
    normals: new Float32Array([
      0, 1, 0,
      -1, 0, 0,
      1, 0, 0,
      0, 0, -1,
      0, 0, 1,
    ]),
    indices: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 2, 3, 4],
  };
  const before = mesh.positions[1];
  applyBrushInPlace({
    ...mesh,
    center: [0, 1, 0],
    radius: 0.8,
    strength: 1,
    brush: 'smooth',
  });
  assert.ok(mesh.positions[1] < before);
});
