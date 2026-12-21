import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Subdivided surfaces allow the existing vertex-based sculpt brushes to affect parts.
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z, 18, 18, 18);
const ball = (x = 1, y = 1, z = 1) => new THREE.SphereGeometry(1, 48, 32).scale(x, y, z);
const cylinder = (top, bottom, height, sides = 32) => new THREE.CylinderGeometry(top, bottom, height, sides, 18, false);
const poly = (Ctor, detail = 3) => {
  const source = new Ctor(1, detail);
  source.deleteAttribute('normal'); source.deleteAttribute('uv');
  const geometry = mergeVertices(source); source.dispose(); return geometry;
};
const wedge = () => {
  const geometry = box(2, 1.5, 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + .75) / 1.5;
    p.setY(i, -.75 + t * (p.getZ(i) + 1) * .75);
  }
  return geometry;
};
const make = (label, category, y, build, color = '#c4a4c1') => ({ label, category, y, build, color });
export const PRIMITIVES = {
  sculptOrb: make('Sculpt Orb', 'Sculpt bases', 1.26, () => ball(1.26, 1.26, 1.26), '#d8a39a'),
  sculptCube: make('Sculpt Cube', 'Sculpt bases', 1, () => box(2, 2, 2)),
  sculptEgg: make('Egg', 'Sculpt bases', 1.2, () => ball(.8, 1.2, .8)),
  sculptCapsule: make('Capsule', 'Sculpt bases', 1.4, () => new THREE.CapsuleGeometry(.65, 1.5, 16, 32)),
  sculptHead: make('Round Head', 'Sculpt bases', 1, () => ball(1.15, 1, .9)),
  sculptBody: make('Body', 'Sculpt bases', 1.35, () => ball(.8, 1.35, .55)),
  box: make('Block', 'Parts', .75, () => box(1.5, 1.5, 1.5), '#7c9ee8'),
  sphere: make('Ball', 'Parts', .9, () => ball(.9, .9, .9), '#ef92ab'),
  cylinder: make('Cylinder', 'Parts', .8, () => cylinder(.68, .68, 1.6), '#72d7be'),
  wedge: make('Wedge', 'Parts', .75, wedge, '#e9b875'),
  slab: make('Slab', 'Parts', .2, () => box(2, .4, 2)),
  pillar: make('Pillar', 'Parts', 1.5, () => box(.65, 3, .65)),
  cone: make('Cone', 'Geometric', .8, () => cylinder(.001, .78, 1.6), '#e9b875'),
  pyramid: make('Pyramid', 'Geometric', .9, () => cylinder(.001, 1.1, 1.8, 4)),
  hexagon: make('Hex Prism', 'Geometric', .9, () => cylinder(.85, .85, 1.8, 6)),
  octagon: make('Oct Prism', 'Geometric', .9, () => cylinder(.85, .85, 1.8, 8)),
  taper: make('Taper', 'Geometric', .85, () => cylinder(.4, .9, 1.7)),
  icosphere: make('Icosphere', 'Geometric', 1, () => poly(THREE.IcosahedronGeometry)),
  octasphere: make('Octasphere', 'Geometric', 1, () => poly(THREE.OctahedronGeometry, 4)),
  torus: make('Torus', 'Curves', .95, () => new THREE.TorusGeometry(.7, .25, 24, 64), '#a792e8'),
  thinTorus: make('Thin Ring', 'Curves', 1, () => new THREE.TorusGeometry(.85, .12, 20, 64)),
  thickTorus: make('Thick Ring', 'Curves', 1, () => new THREE.TorusGeometry(.62, .36, 24, 64)),
  donutWide: make('Wide Donut', 'Curves', .85, () => new THREE.TorusGeometry(.65, .28, 24, 64).scale(1.25, 1, 1)),
  disk: make('Disk', 'Curves', .15, () => cylinder(1, 1, .3)),
  plane: { ...make('Plane', 'Surfaces', .012, () => new THREE.PlaneGeometry(4, 4, 32, 32), '#596071'), rotationX: -Math.PI / 2 },
};
