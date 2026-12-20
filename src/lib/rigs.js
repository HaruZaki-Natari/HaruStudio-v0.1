export const RIG_DEFINITIONS = {
  R6: {
    id: 'R6',
    label: 'R6',
    description: 'Rig แบบคลาสสิก 6 ชิ้น ใช้กับเกมเก่าและ avatar R6',
    bones: [
      { name: 'HumanoidRootPart', parent: null, label: 'Root' },
      { name: 'Torso', parent: 'HumanoidRootPart', label: 'Torso' },
      { name: 'Head', parent: 'Torso', label: 'Head' },
      { name: 'Left Arm', parent: 'Torso', label: 'Left Arm' },
      { name: 'Right Arm', parent: 'Torso', label: 'Right Arm' },
      { name: 'Left Leg', parent: 'Torso', label: 'Left Leg' },
      { name: 'Right Leg', parent: 'Torso', label: 'Right Leg' },
    ],
  },
  R15: {
    id: 'R15',
    label: 'R15',
    description: 'Rig แบบ R15 มีข้อต่อครบ แนะนำสำหรับ animation ใหม่',
    bones: [
      { name: 'HumanoidRootPart', parent: null, label: 'Root' },
      { name: 'LowerTorso', parent: 'HumanoidRootPart', label: 'Lower Torso' },
      { name: 'UpperTorso', parent: 'LowerTorso', label: 'Upper Torso' },
      { name: 'Head', parent: 'UpperTorso', label: 'Head' },
      { name: 'LeftUpperArm', parent: 'UpperTorso', label: 'Left Upper Arm' },
      { name: 'LeftLowerArm', parent: 'LeftUpperArm', label: 'Left Lower Arm' },
      { name: 'LeftHand', parent: 'LeftLowerArm', label: 'Left Hand' },
      { name: 'RightUpperArm', parent: 'UpperTorso', label: 'Right Upper Arm' },
      { name: 'RightLowerArm', parent: 'RightUpperArm', label: 'Right Lower Arm' },
      { name: 'RightHand', parent: 'RightLowerArm', label: 'Right Hand' },
      { name: 'LeftUpperLeg', parent: 'LowerTorso', label: 'Left Upper Leg' },
      { name: 'LeftLowerLeg', parent: 'LeftUpperLeg', label: 'Left Lower Leg' },
      { name: 'LeftFoot', parent: 'LeftLowerLeg', label: 'Left Foot' },
      { name: 'RightUpperLeg', parent: 'LowerTorso', label: 'Right Upper Leg' },
      { name: 'RightLowerLeg', parent: 'RightUpperLeg', label: 'Right Lower Leg' },
      { name: 'RightFoot', parent: 'RightLowerLeg', label: 'Right Foot' },
    ],
  },
};

export function getRig(id) {
  return RIG_DEFINITIONS[id] ?? RIG_DEFINITIONS.R15;
}

export function boneNames(rig) {
  return rig.bones.map((bone) => bone.name);
}

export function emptyPose(rig) {
  return Object.fromEntries(rig.bones.map((bone) => [bone.name, [0, 0, 0]]));
}

export function defaultClip(rig, name = 'HaruClip') {
  return {
    name,
    rig: rig.id,
    loop: true,
    duration: 1,
    keyframes: [],
  };
}
