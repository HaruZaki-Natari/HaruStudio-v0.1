import { getRig } from './rigs.js';

export const PRIORITY_LABELS = {
  Idle: 0,
  Movement: 1,
  Action: 2,
  Action2: 3,
  Action3: 4,
  Action4: 5,
  Core: 1000,
};

const XML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function xmlEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => XML_ESCAPES[character]);
}

export function clampPose(pose, rig) {
  const result = {};
  rig.bones.forEach((bone) => {
    const value = pose?.[bone.name] ?? [0, 0, 0];
    result[bone.name] = [
      Number.isFinite(value[0]) ? value[0] : 0,
      Number.isFinite(value[1]) ? value[1] : 0,
      Number.isFinite(value[2]) ? value[2] : 0,
    ];
  });
  return result;
}

export function lerpPose(a, b, t, rig) {
  const poseA = clampPose(a, rig);
  const poseB = clampPose(b, rig);
  const result = {};
  rig.bones.forEach((bone) => {
    const from = poseA[bone.name];
    const to = poseB[bone.name];
    result[bone.name] = [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
    ];
  });
  return result;
}

export function samplePose(clip, time) {
  const rig = getRig(clip.rig);
  const frames = [...(clip.keyframes ?? [])].sort((a, b) => a.time - b.time);
  if (frames.length === 0) return null;
  if (frames.length === 1 || time <= frames[0].time) return clampPose(frames[0].pose, rig);
  const last = frames[frames.length - 1];
  if (time >= last.time) return clampPose(last.pose, rig);
  for (let i = 0; i < frames.length - 1; i += 1) {
    const from = frames[i];
    const to = frames[i + 1];
    if (time >= from.time && time <= to.time) {
      const span = Math.max(1e-6, to.time - from.time);
      return lerpPose(from.pose, to.pose, (time - from.time) / span, rig);
    }
  }
  return clampPose(last.pose, rig);
}

function multiply(a, b) {
  const result = Array.from({ length: 9 }, () => 0);
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      for (let k = 0; k < 3; k += 1) {
        result[row * 3 + column] += a[row * 3 + k] * b[k * 3 + column];
      }
    }
  }
  return result;
}

export function eulerXYZMatrix(degrees) {
  const [rx, ry, rz] = degrees.map((value) => (value * Math.PI) / 180);
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const z = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return multiply(multiply(x, y), z);
}

function cframeXml(degrees) {
  const matrix = eulerXYZMatrix(degrees);
  const values = matrix.map((value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(6))));
  return [
    '<CoordinateFrame name="CFrame">',
    '<X>0</X><Y>0</Y><Z>0</Z>',
    `<R00>${values[0]}</R00><R01>${values[1]}</R01><R02>${values[2]}</R02>`,
    `<R10>${values[3]}</R10><R11>${values[4]}</R11><R12>${values[5]}</R12>`,
    `<R20>${values[6]}</R20><R21>${values[7]}</R21><R22>${values[8]}</R22>`,
    '</CoordinateFrame>',
  ].join('');
}

function poseTree(rig, pose, parentName, nextId) {
  const children = rig.bones.filter((bone) => bone.parent === parentName);
  return children
    .map((bone) => {
      const id = nextId();
      const nested = poseTree(rig, pose, bone.name, nextId);
      return [
        `        <Item class="Pose" referent="RBX${id}">`,
        '          <Properties>',
        `            <string name="Name">${xmlEscape(bone.name)}</string>`,
        `            ${cframeXml(pose[bone.name] ?? [0, 0, 0])}`,
        '          </Properties>',
        nested,
        '        </Item>',
      ].join('\n');
    })
    .join('\n');
}

export function validateClip(clip) {
  const rig = getRig(clip.rig);
  const errors = [];
  const warnings = [];
  const frames = [...(clip.keyframes ?? [])].sort((a, b) => a.time - b.time);
  if (frames.length === 0) errors.push('ยังไม่มี keyframe');
  if (!(clip.duration > 0)) errors.push('ความยาว clip ต้องมากกว่า 0');
  const seen = new Set();
  frames.forEach((frame, index) => {
    if (!Number.isFinite(frame.time) || frame.time < 0) errors.push(`Keyframe ${index + 1}: เวลาไม่ถูกต้อง`);
    if (frame.time > clip.duration + 1e-6) warnings.push(`Keyframe ${index + 1}: อยู่หลังความยาว clip`);
    const key = frame.time.toFixed(3);
    if (seen.has(key)) warnings.push(`มี keyframe ซ้ำที่เวลา ${key}s`);
    seen.add(key);
    if (!frame.pose) errors.push(`Keyframe ${index + 1}: ไม่มี pose`);
    else {
      const missing = rig.bones.filter((bone) => !Array.isArray(frame.pose[bone.name]));
      if (missing.length > 0) warnings.push(`Keyframe ${index + 1}: ขาด pose ของ ${missing.length} bone`);
    }
  });
  return { ok: errors.length === 0, errors, warnings, frames };
}

/**
 * Builds a Roblox KeyframeSequence .rbxmx that can be inserted into AnimSaves
 * and loaded through the Animation Editor.
 */
export function buildKeyframeSequenceRbxmx(clip) {
  const rig = getRig(clip.rig);
  const { errors, frames } = validateClip(clip);
  if (errors.length > 0) throw new Error(errors.join(' · '));
  const sorted = frames;
  let id = 1;
  const nextId = () => id++;
  const keyframeXml = sorted
    .map((frame) => {
      const pose = clampPose(frame.pose, rig);
      const root = rig.bones.find((bone) => bone.parent === null);
      const keyframeId = nextId();
      const rootId = nextId();
      const children = poseTree(rig, pose, root.name, nextId);
      const rootPose = [
        `    <Item class="Pose" referent="RBX${rootId}">`,
        '      <Properties>',
        `        <string name="Name">${xmlEscape(root.name)}</string>`,
        `        ${cframeXml(pose[root.name] ?? [0, 0, 0])}`,
        '      </Properties>',
        children,
        '    </Item>',
      ].join('\n');
      return [
        `    <Item class="Keyframe" referent="RBX${keyframeId}">`,
        '      <Properties>',
        '        <string name="Name">Keyframe</string>',
        `        <float name="Time">${frame.time.toFixed(3)}</float>`,
        '      </Properties>',
        rootPose,
        '    </Item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<roblox version="4">',
    '  <Item class="KeyframeSequence" referent="RBX0">',
    '    <Properties>',
    `      <string name="Name">${xmlEscape(clip.name || 'HaruClip')}</string>`,
    `      <bool name="Loop">${clip.loop ? 'true' : 'false'}</bool>`,
    '    </Properties>',
    keyframeXml,
    '  </Item>',
    '</roblox>',
    '',
  ].join('\n');
}
