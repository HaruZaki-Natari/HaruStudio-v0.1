import * as THREE from 'three';
import { getRig } from '../lib/rigs.js';

const PART_COLORS = {
  torso: 0xd2778b,
  limb: 0x7488b5,
  head: 0xe2b3a8,
  accent: 0xff7aa8,
};

const R6_VISUALS = {
  Torso: { pivot: [0, 0, 0], center: [0, 0, 0], size: [2, 2, 1], color: PART_COLORS.torso },
  Head: { pivot: [0, 1.0, 0], center: [0, 0.62, 0], size: [1.2, 1.2, 1.2], color: PART_COLORS.head },
  'Left Arm': { pivot: [1.5, 0.78, 0], center: [0, -0.8, 0], size: [0.95, 1.9, 0.95], color: PART_COLORS.limb },
  'Right Arm': { pivot: [-1.5, 0.78, 0], center: [0, -0.8, 0], size: [0.95, 1.9, 0.95], color: PART_COLORS.limb },
  'Left Leg': { pivot: [0.52, -1.0, 0], center: [0, -0.95, 0], size: [0.95, 1.9, 0.95], color: PART_COLORS.limb },
  'Right Leg': { pivot: [-0.52, -1.0, 0], center: [0, -0.95, 0], size: [0.95, 1.9, 0.95], color: PART_COLORS.limb },
};

const R15_VISUALS = {
  LowerTorso: { pivot: [0, 0, 0], center: [0, 0, 0], size: [2, 1.0, 1.0], color: PART_COLORS.torso },
  UpperTorso: { pivot: [0, 0.5, 0], center: [0, 0.62, 0], size: [2, 1.24, 1.0], color: PART_COLORS.torso },
  Head: { pivot: [0, 1.24, 0], center: [0, 0.58, 0], size: [1.18, 1.16, 1.05], color: PART_COLORS.head },
  LeftUpperArm: { pivot: [1.28, 0.9, 0], center: [0, -0.62, 0], size: [0.78, 1.24, 0.78], color: PART_COLORS.limb },
  LeftLowerArm: { pivot: [0, -1.24, 0], center: [0, -0.56, 0], size: [0.7, 1.12, 0.7], color: PART_COLORS.limb },
  LeftHand: { pivot: [0, -1.12, 0], center: [0, -0.28, 0], size: [0.6, 0.56, 0.64], color: PART_COLORS.head },
  RightUpperArm: { pivot: [-1.28, 0.9, 0], center: [0, -0.62, 0], size: [0.78, 1.24, 0.78], color: PART_COLORS.limb },
  RightLowerArm: { pivot: [0, -1.24, 0], center: [0, -0.56, 0], size: [0.7, 1.12, 0.7], color: PART_COLORS.limb },
  RightHand: { pivot: [0, -1.12, 0], center: [0, -0.28, 0], size: [0.6, 0.56, 0.64], color: PART_COLORS.head },
  LeftUpperLeg: { pivot: [0.52, -0.5, 0], center: [0, -0.68, 0], size: [0.82, 1.36, 0.82], color: PART_COLORS.limb },
  LeftLowerLeg: { pivot: [0, -1.36, 0], center: [0, -0.68, 0], size: [0.74, 1.36, 0.74], color: PART_COLORS.limb },
  LeftFoot: { pivot: [0, -1.36, 0], center: [0, -0.28, 0.22], size: [0.76, 0.56, 1.12], color: PART_COLORS.head },
  RightUpperLeg: { pivot: [-0.52, -0.5, 0], center: [0, -0.68, 0], size: [0.82, 1.36, 0.82], color: PART_COLORS.limb },
  RightLowerLeg: { pivot: [0, -1.36, 0], center: [0, -0.68, 0], size: [0.74, 1.36, 0.74], color: PART_COLORS.limb },
  RightFoot: { pivot: [0, -1.36, 0], center: [0, -0.28, 0.22], size: [0.76, 0.56, 1.12], color: PART_COLORS.head },
};

export class RigView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'RigPreview';
    this.scene.add(this.root);
    this.rig = null;
    this.groups = new Map();
    this.parts = [];
    this.selected = null;
    this.pose = {};
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  clear() {
    this.root.traverse((node) => {
      if (node.isMesh) {
        node.geometry?.dispose();
        node.material?.dispose();
      }
    });
    this.root.clear();
    this.groups.clear();
    this.parts = [];
  }

  build(rigId) {
    this.clear();
    this.rig = getRig(rigId);
    const visuals = rigId === 'R6' ? R6_VISUALS : R15_VISUALS;
    const rootBone = this.rig.bones.find((bone) => bone.parent === null);
    const rootGroup = new THREE.Group();
    rootGroup.position.set(0, rigId === 'R6' ? 3.05 : 3.78, 0);
    rootGroup.userData.boneName = rootBone.name;
    this.root.add(rootGroup);
    this.groups.set(rootBone.name, rootGroup);

    const makeBones = (parentName) => {
      const children = this.rig.bones.filter((bone) => bone.parent === parentName);
      children.forEach((bone) => {
        const parentGroup = this.groups.get(parentName);
        const visual = visuals[bone.name];
        const group = new THREE.Group();
        if (visual) group.position.fromArray(visual.pivot);
        group.userData.boneName = bone.name;
        parentGroup.add(group);
        this.groups.set(bone.name, group);

        if (visual) {
          const geometry = new THREE.BoxGeometry(...visual.size);
          const material = new THREE.MeshStandardMaterial({
            color: visual.color,
            roughness: 0.62,
            metalness: 0.04,
            emissive: 0x000000,
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.fromArray(visual.center);
          mesh.userData.boneName = bone.name;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
          this.parts.push(mesh);
        }
        makeBones(bone.name);
      });
    };
    makeBones(rootBone.name);
    this.setSelected(this.selected);
  }

  setPose(pose) {
    if (!this.rig) return;
    this.pose = pose ?? {};
    this.rig.bones.forEach((bone) => {
      const group = this.groups.get(bone.name);
      if (!group) return;
      const rotation = this.pose[bone.name] ?? [0, 0, 0];
      group.rotation.set(
        THREE.MathUtils.degToRad(rotation[0]),
        THREE.MathUtils.degToRad(rotation[1]),
        THREE.MathUtils.degToRad(rotation[2]),
        'XYZ',
      );
    });
  }

  setSelected(name) {
    this.selected = name;
    this.parts.forEach((part) => {
      const isSelected = part.userData.boneName === name;
      part.material.emissive.setHex(isSelected ? PART_COLORS.accent : 0x000000);
      part.material.emissiveIntensity = isSelected ? 0.8 : 0;
    });
  }

  pick(raycaster) {
    if (!this.root.visible) return null;
    const hits = raycaster.intersectObjects(this.parts, false);
    return hits[0]?.object?.userData?.boneName ?? null;
  }

  getBounds() {
    const box = new THREE.Box3().setFromObject(this.root);
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 6, 1));
    return box;
  }
}
