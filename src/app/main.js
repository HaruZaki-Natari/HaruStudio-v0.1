import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Viewer } from './viewer.js';
import { validateModel } from '../lib/validate.js';
import { buildGltf } from '../lib/gltf.js';
import { buildObj, safeName } from '../lib/obj.js';
import { buildKeyframeSequenceRbxmx, samplePose, validateClip } from '../lib/animation.js';
import { getRig, boneNames, emptyPose, defaultClip } from '../lib/rigs.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

const refs = {
  viewportHost: $('viewport-host'),
  undo: $('undo-btn'),
  redo: $('redo-btn'),
  help: $('help-btn'),
  inspectorToggle: $('inspector-toggle'),
  inspectorClose: $('inspector-close'),
  export: $('export-btn'),
  inspector: $('inspector'),
  inspectorScrim: $('inspector-scrim'),
  inspectorTitle: $('inspector-title'),
  panelObject: $('panel-object'),
  panelSculpt: $('panel-sculpt'),
  panelAnimate: $('panel-animate'),
  railObject: $('rail-object'),
  railSculpt: $('rail-sculpt'),
  railAnimate: $('rail-animate'),
  dockObject: $('dock-object'),
  dockSculpt: $('dock-sculpt'),
  dockAnimate: $('dock-animate'),
  addGrid: $('add-grid'),
  objectEmpty: $('object-empty'),
  objectProps: $('object-props'),
  objName: $('obj-name'),
  objMeta: $('obj-meta'),
  transformGrid: $('transform-grid'),
  objColor: $('obj-color'),
  objRoughness: $('obj-roughness'),
  objRoughnessValue: $('obj-roughness-value'),
  objMetalness: $('obj-metalness'),
  objMetalnessValue: $('obj-metalness-value'),
  sceneCount: $('scene-count'),
  outliner: $('outliner'),
  objDockTitle: $('obj-dock-title'),
  objDockStats: $('obj-dock-stats'),
  sculptTarget: $('sculpt-target'),
  sculptMeta: $('sculpt-meta'),
  sculptHint: $('sculpt-hint'),
  sculptDockTarget: $('sculpt-dock-target'),
  sculptSymmetry: $('sculpt-symmetry'),
  dockSymmetry: $('dock-symmetry'),
  brushSize: $('brush-size'),
  brushSizeValue: $('brush-size-value'),
  brushStrength: $('brush-strength'),
  brushStrengthValue: $('brush-strength-value'),
  clipName: $('clip-name'),
  clipDuration: $('clip-duration'),
  clipLoop: $('clip-loop'),
  animMeta: $('anim-meta'),
  boneCount: $('bone-count'),
  boneList: $('bone-list'),
  selectedBoneLabel: $('selected-bone-label'),
  poseX: $('pose-x'),
  poseXValue: $('pose-x-value'),
  poseY: $('pose-y'),
  poseYValue: $('pose-y-value'),
  poseZ: $('pose-z'),
  poseZValue: $('pose-z-value'),
  resetBone: $('reset-bone'),
  animPlay: $('anim-play'),
  animTime: $('anim-time'),
  animAddKey: $('anim-add-key'),
  animDeleteKey: $('anim-delete-key'),
  animScrub: $('anim-scrub'),
  timelineMarkers: $('timeline-markers'),
  timelineEnd: $('timeline-end'),
  toast: $('toast'),
  modalRoot: $('modal-root'),
};

const state = {
  mode: 'object',
  selection: null,
  brush: 'clay',
  symmetry: true,
  rigId: 'R6',
  clips: new Map(),
  selectedBone: 'Head',
  currentTime: 0,
  playing: false,
  poseDraft: null,
  modal: null,
  toastTimer: null,
};

const viewer = new Viewer(refs.viewportHost, {
  onSceneChange: (stats) => {
    renderSceneStats(stats);
    if (state.mode !== 'animate') {
      renderOutliner();
      renderObjectSelection(viewer.getSelectionInfo());
      renderSculptTarget(viewer.getSelectionInfo());
    }
  },
  onSelectionChange: (info) => {
    state.selection = info;
    if (state.mode === 'animate') return;
    renderObjectSelection(info);
    renderSculptTarget(info);
    renderOutliner();
  },
  onHistoryChange: (canUndo, canRedo) => {
    refs.undo.disabled = !canUndo;
    refs.redo.disabled = !canRedo;
  },
  onBonePick: (boneName) => {
    if (boneName) selectBone(boneName);
  },
  onFrame: (dt) => tickAnimation(dt),
});

function makeInitialClip(rigId) {
  const rig = getRig(rigId);
  const clip = defaultClip(rig, 'HaruIdle');
  clip.keyframes = [{ time: 0, pose: emptyPose(rig) }];
  return clip;
}

function ensureClip(rigId) {
  if (!state.clips.has(rigId)) state.clips.set(rigId, makeInitialClip(rigId));
  return state.clips.get(rigId);
}

function clonePose(pose, rig = getRig(state.rigId)) {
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

function emptyPoseForRig(rigId = state.rigId) {
  return emptyPose(getRig(rigId));
}

function currentClip() {
  return ensureClip(state.rigId);
}

function currentSample(time = state.currentTime) {
  const clip = currentClip();
  return samplePose(clip, time) ?? emptyPoseForRig();
}

function findKeyframe(time = state.currentTime, tolerance = 0.0015) {
  return currentClip().keyframes.find((frame) => Math.abs(frame.time - time) <= tolerance) ?? null;
}

function sortedFrames() {
  return [...currentClip().keyframes].sort((a, b) => a.time - b.time);
}

function formatNumber(value) {
  return Number(value).toLocaleString('en-US');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function showToast(message, type = '') {
  clearTimeout(state.toastTimer);
  refs.toast.textContent = message;
  refs.toast.className = `toast show${type ? ` ${type}` : ''}`;
  state.toastTimer = setTimeout(() => {
    refs.toast.className = 'toast';
  }, 2600);
}

function renderSceneStats(stats = viewer.getStats()) {
  refs.objDockStats.textContent = `${formatNumber(stats.triangles)} tris · ${formatNumber(stats.vertices)} verts`;
  refs.sceneCount.textContent = String(stats.objects);
  if (!state.selection) refs.objDockTitle.textContent = stats.objects > 0 ? 'ยังไม่ได้เลือกวัตถุ' : 'ยังไม่มีวัตถุ';
}

function renderOutliner() {
  const fragment = document.createDocumentFragment();
  refs.outliner.replaceChildren(fragment);
  const currentId = viewer.selected?.userData?.id ?? null;
  viewer.objects.forEach((object) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `outliner-row${object.userData.id === currentId ? ' is-active' : ''}`;
    button.dataset.selectId = object.userData.id;
    const swatch = document.createElement('span');
    swatch.className = 'outliner-swatch';
    swatch.style.background = `#${object.material.color.getHexString()}`;
    const name = document.createElement('span');
    name.className = 'outliner-name';
    name.textContent = object.name;
    const kind = document.createElement('span');
    kind.className = 'outliner-kind';
    kind.textContent = object.userData.kind === 'sculptOrb' ? 'orb' : object.userData.kind;
    button.append(swatch, name, kind);
    button.addEventListener('click', () => viewer.select(object.userData.id));
    fragment.append(button);
  });
  refs.outliner.append(fragment);
}

function setFieldValue(element, value) {
  if (document.activeElement !== element) element.value = value;
}

function makeMetaChip(text, warn = false) {
  const chip = document.createElement('span');
  chip.className = `meta-chip${warn ? ' warn' : ''}`;
  chip.textContent = text;
  return chip;
}

function renderObjectSelection(info) {
  if (state.mode === 'animate') return;
  if (!info) {
    refs.objectProps.hidden = true;
    refs.objectEmpty.hidden = false;
    return;
  }
  refs.objectEmpty.hidden = true;
  refs.objectProps.hidden = false;
  setFieldValue(refs.objName, info.name);
  setFieldValue(refs.objColor, info.color);
  setFieldValue(refs.objRoughness, info.roughness.toFixed(2));
  setFieldValue(refs.objMetalness, info.metalness.toFixed(2));
  refs.objRoughnessValue.textContent = info.roughness.toFixed(2);
  refs.objMetalnessValue.textContent = info.metalness.toFixed(2);

  refs.objMeta.replaceChildren(
    makeMetaChip(`${formatNumber(info.vertices)} verts`),
    makeMetaChip(`${formatNumber(info.triangles)} tris`, info.triangles > 20000),
    makeMetaChip(info.kind === 'sculptOrb' ? 'sculpt orb' : info.kind),
  );

  refs.transformGrid.querySelectorAll('[data-prop]').forEach((input) => {
    const property = input.dataset.prop;
    const axis = input.dataset.axis;
    const axisIndex = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const value = info[property]?.[axisIndex];
    if (!Number.isFinite(value)) return;
    const digits = property === 'rotation' ? 0 : 2;
    setFieldValue(input, Number(value).toFixed(digits));
  });

  refs.objDockTitle.textContent = info.name;
}

function renderSculptTarget(info) {
  if (state.mode !== 'sculpt') return;
  if (!info) {
    refs.sculptTarget.textContent = 'ยังไม่ได้เลือกวัตถุ';
    refs.sculptDockTarget.textContent = 'ยังไม่ได้เลือก';
    refs.sculptMeta.replaceChildren();
    refs.sculptHint.innerHTML = '<svg class="icon"><use href="#i-brush"></use></svg><p>เลือกวัตถุจาก viewport หรือ outliner ก่อนเริ่มปั้น</p>';
    return;
  }
  refs.sculptTarget.textContent = info.name;
  refs.sculptDockTarget.textContent = info.name;
  refs.sculptMeta.replaceChildren(
    makeMetaChip(`${formatNumber(info.vertices)} verts`),
    makeMetaChip(`${formatNumber(info.triangles)} tris`, info.triangles > 20000),
  );
  refs.sculptHint.innerHTML = '<svg class="icon"><use href="#i-brush"></use></svg><p>เลือก brush แล้วลากนิ้วบนผิวโมเดล ใช้สองนิ้วเพื่อหมุนกล้อง</p>';
}

function applyModeChrome(mode) {
  app.dataset.mode = mode;
  document.querySelectorAll('.mode-btn').forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });

  refs.panelObject.hidden = mode !== 'object';
  refs.panelSculpt.hidden = mode !== 'sculpt';
  refs.panelAnimate.hidden = mode !== 'animate';
  refs.railObject.hidden = mode !== 'object';
  refs.railSculpt.hidden = mode !== 'sculpt';
  refs.railAnimate.hidden = mode !== 'animate';
  refs.dockObject.hidden = mode !== 'object';
  refs.dockSculpt.hidden = mode !== 'sculpt';
  refs.dockAnimate.hidden = mode !== 'animate';
  refs.inspectorTitle.textContent = mode === 'object' ? 'โมเดล' : mode === 'sculpt' ? 'ปั้น' : 'อนิเมชัน';
}

function setMode(mode) {
  if (!['object', 'sculpt', 'animate'].includes(mode)) return;
  if (state.mode === 'animate' && mode !== 'animate') setPlaying(false);
  state.mode = mode;
  applyModeChrome(mode);

  if (mode === 'animate') {
    prepareAnimationMode();
  }

  viewer.setMode(mode);

  if (mode === 'object') {
    renderObjectSelection(viewer.getSelectionInfo());
    renderSceneStats(viewer.getStats());
    renderOutliner();
  }

  if (mode === 'sculpt') {
    ensureSculptTarget();
    renderSculptTarget(viewer.getSelectionInfo());
    renderOutliner();
    viewer.setBrush({
      brush: state.brush,
      radius: Number(refs.brushSize.value),
      strength: Number(refs.brushStrength.value),
      symmetry: state.symmetry,
    });
  }

  if (mode === 'animate') {
    syncAnimationUI();
  }

  closeInspector();
}

function ensureSculptTarget() {
  if (viewer.selected) return;
  if (viewer.objects.length > 0) {
    viewer.select(viewer.objects[viewer.objects.length - 1].userData.id);
    return;
  }
  viewer.addPrimitive('sculptOrb');
  showToast('เพิ่ม Sculpt Orb ให้เริ่มปั้น');
}

function prepareAnimationMode() {
  ensureClip(state.rigId);
  const rig = getRig(state.rigId);
  const names = boneNames(rig);
  if (!names.includes(state.selectedBone)) state.selectedBone = 'Head';
  const clip = currentClip();
  state.currentTime = Math.min(Math.max(0, state.currentTime), Math.max(0.1, clip.duration));
  state.poseDraft = currentSample(state.currentTime);
  viewer.setRig(state.rigId);
  viewer.setPose(state.poseDraft);
  viewer.setBoneSelected(state.selectedBone);
}

function selectRig(rigId) {
  if (!['R6', 'R15'].includes(rigId) || rigId === state.rigId) return;
  setPlaying(false);
  state.rigId = rigId;
  const rig = getRig(rigId);
  const names = boneNames(rig);
  if (!names.includes(state.selectedBone)) state.selectedBone = 'Head';
  const clip = ensureClip(rigId);
  state.currentTime = Math.min(state.currentTime, Math.max(0.1, clip.duration));
  state.poseDraft = currentSample(state.currentTime);
  document.querySelectorAll('.rig-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.rig === rigId);
  });
  viewer.setRig(rigId);
  viewer.setPose(state.poseDraft);
  viewer.setBoneSelected(state.selectedBone);
  syncAnimationUI();
  showToast(`สลับเป็น ${rigId} แล้ว`);
}

function setPlaying(playing) {
  if (playing && currentClip().keyframes.length === 0) {
    showToast('เพิ่ม keyframe ก่อนเล่น animation', 'error');
    return;
  }
  state.playing = playing;
  if (playing) {
    const duration = Math.max(0.1, currentClip().duration);
    if (state.currentTime >= duration - 0.001) state.currentTime = 0;
  }
  refs.animPlay.setAttribute('aria-label', playing ? 'หยุด animation' : 'เล่น animation');
  refs.animPlay.querySelector('use')?.setAttribute('href', playing ? '#i-pause' : '#i-play');
}

function updateAnimationTimeUI() {
  const clip = currentClip();
  const duration = Math.max(0.1, Number(clip.duration) || 1);
  refs.animTime.textContent = `${state.currentTime.toFixed(2)} / ${duration.toFixed(2)}s`;
  refs.animScrub.max = String(duration);
  refs.timelineEnd.textContent = `${duration.toFixed(2)}s`;
  setFieldValue(refs.animScrub, String(state.currentTime));
  if (document.activeElement !== refs.animScrub) refs.animScrub.value = String(state.currentTime);
}

function setCurrentTime(time, { resetDraft = true } = {}) {
  const clip = currentClip();
  const duration = Math.max(0.1, Number(clip.duration) || 1);
  state.currentTime = Math.min(Math.max(0, Number(time) || 0), duration);
  const sampled = samplePose(clip, state.currentTime);
  if (resetDraft) state.poseDraft = sampled ?? emptyPoseForRig();
  const pose = state.poseDraft ?? sampled ?? emptyPoseForRig();
  viewer.setPose(pose);
  updateAnimationTimeUI();
  if (resetDraft) syncPoseControls();
}

function renderMarkers() {
  const clip = currentClip();
  const duration = Math.max(0.1, Number(clip.duration) || 1);
  refs.timelineMarkers.replaceChildren();
  sortedFrames().forEach((frame) => {
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'key-marker';
    marker.style.left = `${Math.min(100, Math.max(0, (frame.time / duration) * 100))}%`;
    marker.title = `Keyframe ${frame.time.toFixed(2)}s`;
    marker.setAttribute('aria-label', `ไปยัง keyframe ${frame.time.toFixed(2)} วินาที`);
    marker.addEventListener('click', () => {
      setPlaying(false);
      setCurrentTime(frame.time);
    });
    refs.timelineMarkers.append(marker);
  });
}

function renderAnimationMeta() {
  const clip = currentClip();
  const rig = getRig(state.rigId);
  refs.animMeta.replaceChildren(
    makeMetaChip(state.rigId),
    makeMetaChip(`${formatNumber(clip.keyframes.length)} keys`),
    makeMetaChip(`${Number(clip.duration).toFixed(1)}s`),
    makeMetaChip(clip.loop ? 'loop' : 'once'),
    makeMetaChip(`${rig.bones.length} bones`),
  );
  refs.boneCount.textContent = String(rig.bones.length);
}

function syncBones() {
  const rig = getRig(state.rigId);
  const names = boneNames(rig);
  if (!names.includes(state.selectedBone)) state.selectedBone = 'Head';
  refs.boneList.replaceChildren();
  rig.bones.forEach((bone, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bone-row${bone.name === state.selectedBone ? ' is-active' : ''}`;
    button.dataset.bone = bone.name;
    const count = document.createElement('span');
    count.className = 'bone-index';
    count.textContent = String(index + 1).padStart(2, '0');
    const label = document.createElement('span');
    label.textContent = bone.label ?? bone.name;
    button.append(count, label);
    button.addEventListener('click', () => selectBone(bone.name));
    refs.boneList.append(button);
  });
  refs.selectedBoneLabel.textContent = state.selectedBone;
  viewer.setBoneSelected(state.selectedBone);
}

function syncPoseControls() {
  const pose = state.poseDraft ?? currentSample();
  const rotation = pose[state.selectedBone] ?? [0, 0, 0];
  refs.poseX.value = String(Math.round(rotation[0]));
  refs.poseY.value = String(Math.round(rotation[1]));
  refs.poseZ.value = String(Math.round(rotation[2]));
  refs.poseXValue.textContent = `${Math.round(rotation[0])}°`;
  refs.poseYValue.textContent = `${Math.round(rotation[1])}°`;
  refs.poseZValue.textContent = `${Math.round(rotation[2])}°`;
}

function syncAnimationUI() {
  const clip = currentClip();
  const rig = getRig(state.rigId);
  const names = boneNames(rig);
  if (!names.includes(state.selectedBone)) state.selectedBone = 'Head';
  setFieldValue(refs.clipName, clip.name);
  setFieldValue(refs.clipDuration, Number(clip.duration).toFixed(1));
  refs.clipLoop.setAttribute('aria-pressed', String(Boolean(clip.loop)));
  updateAnimationTimeUI();
  renderMarkers();
  renderAnimationMeta();
  syncBones();
  syncPoseControls();
  viewer.setPose(state.poseDraft ?? currentSample());
}

function selectBone(name) {
  if (!boneNames(getRig(state.rigId)).includes(name)) return;
  state.selectedBone = name;
  document.querySelectorAll('.bone-row').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.bone === name);
  });
  refs.selectedBoneLabel.textContent = name;
  viewer.setBoneSelected(name);
  syncPoseControls();
}

function commitDraftPose(pose) {
  const rig = getRig(state.rigId);
  state.poseDraft = clonePose(pose, rig);
  const existing = findKeyframe(state.currentTime);
  if (existing) existing.pose = clonePose(state.poseDraft, rig);
  viewer.setPose(state.poseDraft);
  syncPoseControls();
}

function setBoneAxis(axis, degrees) {
  if (!state.poseDraft) state.poseDraft = currentSample();
  const pose = clonePose(state.poseDraft);
  const current = pose[state.selectedBone] ?? [0, 0, 0];
  current[axis] = Number(degrees) || 0;
  pose[state.selectedBone] = current;
  commitDraftPose(pose);
}

function toggleSymmetry(enabled) {
  state.symmetry = Boolean(enabled);
  refs.sculptSymmetry.setAttribute('aria-pressed', String(state.symmetry));
  refs.dockSymmetry.setAttribute('aria-pressed', String(state.symmetry));
  refs.dockSymmetry.classList.toggle('is-active', state.symmetry);
  viewer.setBrush({ symmetry: state.symmetry });
}

function setBrush(brush) {
  state.brush = brush;
  document.querySelectorAll('.brush-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.brush === brush);
  });
  viewer.setBrush({ brush });
}

function findNearestFrame(time = state.currentTime, maxDistance = 0.04) {
  let best = null;
  let bestDistance = Infinity;
  currentClip().keyframes.forEach((frame) => {
    const distance = Math.abs(frame.time - time);
    if (distance < bestDistance) {
      best = frame;
      bestDistance = distance;
    }
  });
  return bestDistance <= maxDistance ? best : null;
}

function addKeyframe() {
  setPlaying(false);
  const clip = currentClip();
  const rig = getRig(state.rigId);
  if (!state.poseDraft) state.poseDraft = currentSample();
  const time = Number(state.currentTime.toFixed(3));
  const existing = findKeyframe(time, 0.0015);
  if (existing) {
    existing.pose = clonePose(state.poseDraft, rig);
    showToast(`อัปเดต keyframe ที่ ${time.toFixed(2)}s`);
  } else {
    clip.keyframes.push({ time, pose: clonePose(state.poseDraft, rig) });
    clip.keyframes.sort((a, b) => a.time - b.time);
    showToast(`เพิ่ม keyframe ที่ ${time.toFixed(2)}s`);
  }
  renderMarkers();
  renderAnimationMeta();
  updateAnimationTimeUI();
}

function deleteKeyframe() {
  setPlaying(false);
  const frame = findNearestFrame();
  if (!frame) {
    showToast('ไม่มี keyframe ใกล้ตำแหน่งนี้', 'error');
    return;
  }
  const clip = currentClip();
  const index = clip.keyframes.indexOf(frame);
  if (index >= 0) clip.keyframes.splice(index, 1);
  state.poseDraft = samplePose(clip, state.currentTime) ?? emptyPoseForRig();
  viewer.setPose(state.poseDraft);
  renderMarkers();
  renderAnimationMeta();
  syncPoseControls();
  showToast(`ลบ keyframe ที่ ${frame.time.toFixed(2)}s`);
}

function tickAnimation(dt) {
  if (state.mode !== 'animate' || !state.playing) return;
  const clip = currentClip();
  const duration = Math.max(0.1, Number(clip.duration) || 1);
  let time = state.currentTime + dt;
  if (time >= duration) {
    if (clip.loop) {
      time %= duration;
    } else {
      time = duration;
      state.playing = false;
      refs.animPlay.setAttribute('aria-label', 'เล่น animation');
      refs.animPlay.querySelector('use')?.setAttribute('href', '#i-play');
    }
  }
  state.currentTime = time;
  const pose = samplePose(clip, time) ?? emptyPoseForRig();
  viewer.setPose(pose);
  updateAnimationTimeUI();
  if (!state.playing) {
    state.poseDraft = clonePose(pose, getRig(state.rigId));
    syncPoseControls();
  }
}

function textToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

async function downloadText(filename, text, mime = 'text/plain') {
  if (Capacitor.isNativePlatform()) {
    const result = await Filesystem.writeFile({
      path: filename,
      data: textToBase64(text),
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({
      title: filename,
      url: result.uri,
      dialogTitle: 'บันทึกหรือแชร์ไฟล์',
    });
    return;
  }

  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function snapshotForExport() {
  return viewer.snapshotModel();
}

async function exportModel(kind) {
  try {
    const snapshot = snapshotForExport();
    const validation = validateModel(snapshot);
    if (!validation.ok) {
      showToast(`Export ไม่ได้: ${validation.errors[0]}`, 'error');
      return;
    }
    if (snapshot.length === 0) {
      showToast('ยังไม่มีโมเดลให้ export', 'error');
      return;
    }
    if (kind === 'gltf') {
      const text = buildGltf(snapshot);
      await downloadText('haru-scene.gltf', text, 'model/gltf+json');
      showToast('ส่งออก haru-scene.gltf แล้ว');
    } else {
      const built = buildObj(snapshot, { mtlName: 'haru-scene.mtl' });
      if (kind === 'mtl') {
        await downloadText('haru-scene.mtl', built.mtl, 'text/plain');
        showToast('ส่งออก haru-scene.mtl แล้ว');
      } else {
        await downloadText('haru-scene.obj', built.obj, 'text/plain');
        showToast('ส่งออก haru-scene.obj แล้ว · โหลด MTL แยกถ้าต้องการวัสดุ');
      }
    }
  } catch (error) {
    showToast(`Export ไม่สำเร็จ: ${error.message}`, 'error');
  }
}

async function exportAnimation(rigId) {
  try {
    const clip = ensureClip(rigId);
    const validation = validateClip(clip);
    if (!validation.ok) {
      showToast(`Animation ${rigId}: ${validation.errors[0]}`, 'error');
      return;
    }
    const xml = buildKeyframeSequenceRbxmx(clip);
    const filename = `haru-${rigId.toLowerCase()}-${safeName(clip.name, 'clip')}.rbxmx`;
    await downloadText(filename, xml, 'application/xml');
    showToast(`ส่งออก ${filename} แล้ว`);
  } catch (error) {
    showToast(`Export animation ไม่สำเร็จ: ${error.message}`, 'error');
  }
}

function exportSummaryChips(validation) {
  const chips = [
    `<span class="summary-chip">${formatNumber(validation.stats.objects)} objects</span>`,
    `<span class="summary-chip">${formatNumber(validation.stats.triangles)} tris</span>`,
    `<span class="summary-chip">${formatNumber(validation.stats.vertices)} verts</span>`,
  ];
  if (validation.robloxReady) {
    chips.push('<span class="summary-chip good">อยู่ในเกณฑ์ MeshPart</span>');
  } else if (validation.ok) {
    chips.push('<span class="summary-chip warn">มี mesh ใหญ่กว่า 20k tris</span>');
  } else {
    chips.push('<span class="summary-chip warn">ยัง export ไม่ได้</span>');
  }
  return chips.join('');
}

function clipSummary(rigId) {
  const clip = ensureClip(rigId);
  const validation = validateClip(clip);
  return { clip, validation };
}

function buildExportModal() {
  let snapshot = [];
  let modelValidation;
  try {
    snapshot = snapshotForExport();
    modelValidation = validateModel(snapshot);
  } catch (error) {
    modelValidation = {
      ok: false,
      robloxReady: false,
      errors: [`อ่าน geometry ไม่สำเร็จ: ${error.message}`],
      warnings: [],
      stats: { objects: 0, vertices: 0, triangles: 0, degenerate: 0 },
    };
  }

  const modelDisabled = !modelValidation.ok || snapshot.length === 0;
  const notices = [];
  if (snapshot.length === 0) {
    notices.push('<div class="notice warn">ยังไม่มีโมเดลใน scene — เพิ่มวัตถุก่อน export โมเดล หรือ export animation ด้านล่างได้</div>');
  }
  if (modelValidation.errors.length > 0) {
    notices.push(`<div class="notice error"><strong>พบปัญหา:</strong><ul>${modelValidation.errors.slice(0, 6).map((error) => `<li>${escapeHtml(error)}</li>`).join('')}</ul></div>`);
  }
  if (modelValidation.warnings.length > 0) {
    notices.push(`<div class="notice warn"><strong>ควรตรวจก่อน import:</strong><ul>${modelValidation.warnings.slice(0, 6).map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></div>`);
  }
  if (modelValidation.stats.degenerate > 0 && modelValidation.warnings.length === 0) {
    notices.push('<div class="notice warn">มี triangle ที่แบนหรือซ้ำ อาจทำให้ shading ผิดปกติ</div>');
  }

  const r6 = clipSummary('R6');
  const r15 = clipSummary('R15');
  const animRows = [
    { rig: 'R6', result: r6 },
    { rig: 'R15', result: r15 },
  ].map(({ rig, result }) => {
    const keys = result.clip.keyframes.length;
    const label = result.validation.ok
      ? `${keys} keys · ${Number(result.clip.duration).toFixed(1)}s`
      : escapeHtml(result.validation.errors[0] ?? 'ยังไม่พร้อม');
    return `
      <div class="inline-fields" style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05)">
        <div><div class="setting-title">${rig}</div><div class="setting-sub">${label}</div></div>
        <button type="button" class="secondary-btn small" data-export="anim-${rig.toLowerCase()}" ${result.validation.ok ? '' : 'disabled'}>ดาวน์โหลด</button>
      </div>`;
  }).join('');

  return `
    <div class="modal-backdrop" data-modal-backdrop>
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="export-modal-title">
        <header class="modal-head">
          <div>
            <div class="eyebrow">ROBLOX PIPELINE</div>
            <h2 class="modal-title" id="export-modal-title">Export สำหรับ Roblox</h2>
            <p class="modal-sub">โมเดลเข้าผ่าน 3D Importer · animation เข้าผ่าน Animation Editor</p>
          </div>
          <button type="button" class="icon-btn" data-close-modal aria-label="ปิด">
            <svg class="icon"><use href="#i-close"></use></svg>
          </button>
        </header>
        <div class="modal-body">
          <div class="export-summary">${exportSummaryChips(modelValidation)}</div>
          ${notices.join('')}
          <div class="export-grid">
            <article class="export-card recommended">
              <div class="export-card-head">
                <span class="export-icon"><svg class="icon"><use href="#i-cube"></use></svg></span>
                <div><h3>glTF 2.0</h3><span class="badge">แนะนำ</span></div>
              </div>
              <p>เก็บ geometry หลายวัตถุ วัสดุ และ normals ไว้ในไฟล์เดียว นำเข้า Roblox Studio ผ่าน 3D Importer</p>
              <div class="export-actions">
                <button type="button" class="primary-btn" data-export="gltf" ${modelDisabled ? 'disabled' : ''}>haru-scene.gltf</button>
              </div>
            </article>

            <article class="export-card">
              <div class="export-card-head">
                <span class="export-icon"><svg class="icon"><use href="#i-cube"></use></svg></span>
                <div><h3>Wavefront OBJ</h3></div>
              </div>
              <p>geometry มาตรฐานสำหรับ importer อื่นหรือ pipeline ที่ต้องการ OBJ ดาวน์โหลด MTL แยกหากต้องการวัสดุ</p>
              <div class="export-actions">
                <button type="button" class="secondary-btn small" data-export="obj" ${modelDisabled ? 'disabled' : ''}>.OBJ</button>
                <button type="button" class="secondary-btn small" data-export="mtl" ${modelDisabled ? 'disabled' : ''}>.MTL</button>
              </div>
            </article>

            <article class="export-card wide">
              <div class="export-card-head">
                <span class="export-icon"><svg class="icon"><use href="#i-key"></use></svg></span>
                <div><h3>Animation KeyframeSequence</h3></div>
              </div>
              <p>ไฟล์ .rbxmx สำหรับใส่ใน AnimSaves แล้วโหลดด้วย Animation Editor เลือก rig ให้ตรงกับที่ตั้งท่าไว้</p>
              ${animRows}
            </article>
          </div>

          <div class="howto">
            <h3>วิธีนำเข้า</h3>
            <ol>
              <li>โมเดล: เปิด Studio → 3D Importer → เลือกไฟล์ .gltf หรือ .obj แล้วตรวจ scale/orientation</li>
              <li>Animation: วางไฟล์ .rbxmx ใน AnimSaves ของ rig → เปิด Animation Editor → โหลด clip</li>
              <li>ตรวจว่า rig เป็น R6/R15 ตรงกับ animation และบันทึกเป็นออบเจกต์ในเกม</li>
            </ol>
          </div>
        </div>
        <footer class="modal-footer">
          <button type="button" class="secondary-btn" data-close-modal>ปิด</button>
        </footer>
      </section>
    </div>`;
}

function openExportModal() {
  closeModal();
  state.modal = 'export';
  refs.modalRoot.innerHTML = buildExportModal();
  refs.modalRoot.querySelector('[data-close-modal]')?.focus();
}

function openHelpModal() {
  closeModal();
  state.modal = 'help';
  refs.modalRoot.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop>
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="help-modal-title">
        <header class="modal-head">
          <div>
            <div class="eyebrow">HARU STUDIO v0.1</div>
            <h2 class="modal-title" id="help-modal-title">วิธีใช้และขอบเขต</h2>
            <p class="modal-sub">สตูดิโอ 3D บนมือถือสำหรับปั้นโมเดลและทำ animation ส่งเข้า Roblox</p>
          </div>
          <button type="button" class="icon-btn" data-close-modal aria-label="ปิด">
            <svg class="icon"><use href="#i-close"></use></svg>
          </button>
        </header>
        <div class="modal-body">
          <div class="help-section">
            <h3>เริ่มปั้น</h3>
            <p>เลือกโหมด <strong>ปั้น</strong> แล้วเลือก brush จากแถบซ้าย ลากนิ้วบนผิวเพื่อปั้น ใช้สองนิ้วหมุน/ซูมกล้อง ระบบ Mirror X ช่วยปั้นสองข้างพร้อมกัน และปุ่ม Undo จะย้อนทีละ stroke</p>
          </div>
          <div class="help-section">
            <h3>จัดโมเดล</h3>
            <p>โหมด <strong>โมเดล</strong> ใช้เพิ่ม primitive, ย้าย/หมุน/ขยาย, เปลี่ยนสีและ material, ทำสำเนา หรือลบวัตถุ แต่ละวัตถุจะถูก bake เป็น world space ตอน export</p>
          </div>
          <div class="help-section">
            <h3>ทำ animation</h3>
            <p>เลือก R6 หรือ R15 แล้วเลือก bone จากรายการ ตั้งมุม X/Y/Z และกด <strong>+ Keyframe</strong> ที่ timeline เพื่อบันทึกท่า เลื่อนเวลาแล้วทำท่าถัดไป ระบบจะ interpolate ระหว่าง keyframe ให้</p>
          </div>
          <div class="help-section">
            <h3>ส่งเข้า Roblox</h3>
            <p>เปิด <strong>Export</strong> แล้วเลือก glTF สำหรับโมเดล หรือ .rbxmx สำหรับ animation โมเดลต้อง import ผ่าน 3D Importer ส่วน animation ต้องวางใน AnimSaves และโหลดผ่าน Animation Editor</p>
          </div>
          <div class="help-section">
            <h3>ข้อจำกัด v0.1</h3>
            <ul>
              <li>ยังไม่มี texture painting, UV editor หรือ import โมเดลจากภายนอก</li>
              <li>ยังไม่มี VFX, cloud save หรือระบบโปรเจกต์ถาวร — รีเฟรชหน้าแล้วงานในแท็บจะหาย</li>
              <li>ไฟล์ animation ต้องใช้ rig ให้ตรงกับ R6/R15 และต้องตรวจท่าใน Roblox อีกครั้ง</li>
              <li>mesh ที่เกิน 20,000 triangles ต่อชิ้นควรแบ่งก่อนใช้เป็น MeshPart</li>
            </ul>
          </div>
          <div class="help-section">
            <p class="help-note">v0.1 เน้นไปที่ pipeline ที่ตรวจสอบได้จริง: ปั้น → bake → export → import เข้า Roblox Studio โดยไม่สร้างไฟล์ปลอมที่ Studio เปิดไม่ได้</p>
          </div>
        </div>
        <footer class="modal-footer">
          <button type="button" class="secondary-btn" data-close-modal>เข้าใจแล้ว</button>
        </footer>
      </section>
    </div>`;
  refs.modalRoot.querySelector('[data-close-modal]')?.focus();
}

function closeModal() {
  refs.modalRoot.replaceChildren();
  state.modal = null;
}

function openInspector() {
  refs.inspector.classList.add('open');
  refs.inspectorScrim.hidden = false;
}

function closeInspector() {
  refs.inspector.classList.remove('open');
  refs.inspectorScrim.hidden = true;
}

function syncBrushControls() {
  refs.brushSize.value = String(viewer.brush.radius);
  refs.brushSizeValue.textContent = Number(viewer.brush.radius).toFixed(2);
  refs.brushStrength.value = String(viewer.brush.strength);
  refs.brushStrengthValue.textContent = Number(viewer.brush.strength).toFixed(2);
}

function setupEventListeners() {
  document.querySelectorAll('.mode-btn').forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  });

  refs.undo.addEventListener('click', () => viewer.undo());
  refs.redo.addEventListener('click', () => viewer.redo());
  refs.export.addEventListener('click', openExportModal);
  refs.help.addEventListener('click', openHelpModal);
  refs.inspectorToggle.addEventListener('click', openInspector);
  refs.inspectorClose.addEventListener('click', closeInspector);
  refs.inspectorScrim.addEventListener('click', closeInspector);

  refs.addGrid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add]');
    if (!button) return;
    viewer.addPrimitive(button.dataset.add);
    showToast(`เพิ่ม ${button.textContent.trim()} แล้ว`);
  });

  document.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      if (action === 'frame') viewer.frameSelected();
      if (action === 'duplicate') {
        if (!viewer.selected) {
          showToast('เลือกวัตถุก่อนทำสำเนา', 'error');
          return;
        }
        viewer.duplicateSelected();
        showToast('ทำสำเนาวัตถุแล้ว');
      }
      if (action === 'delete') {
        if (!viewer.selected) {
          showToast('เลือกวัตถุก่อนลบ', 'error');
          return;
        }
        const name = viewer.selected.name;
        viewer.deleteSelected();
        showToast(`ลบ ${name} แล้ว`);
      }
    });
  });

  document.querySelectorAll('.brush-btn').forEach((button) => {
    button.addEventListener('click', () => setBrush(button.dataset.brush));
  });

  document.querySelectorAll('.rig-btn').forEach((button) => {
    button.addEventListener('click', () => selectRig(button.dataset.rig));
  });

  refs.sculptSymmetry.addEventListener('click', () => toggleSymmetry(!state.symmetry));
  refs.dockSymmetry.addEventListener('click', () => toggleSymmetry(!state.symmetry));

  refs.brushSize.addEventListener('input', () => {
    viewer.setBrush({ radius: Number(refs.brushSize.value) });
    refs.brushSizeValue.textContent = Number(refs.brushSize.value).toFixed(2);
  });
  refs.brushStrength.addEventListener('input', () => {
    viewer.setBrush({ strength: Number(refs.brushStrength.value) });
    refs.brushStrengthValue.textContent = Number(refs.brushStrength.value).toFixed(2);
  });

  refs.objName.addEventListener('input', () => {
    viewer.setSelectedName(refs.objName.value);
  });
  refs.objName.addEventListener('blur', () => {
    if (!refs.objName.value.trim()) {
      const info = viewer.getSelectionInfo();
      if (info) refs.objName.value = info.name;
    }
  });
  refs.objColor.addEventListener('input', () => viewer.setSelectedColor(refs.objColor.value));
  refs.objRoughness.addEventListener('input', () => {
    const value = Number(refs.objRoughness.value);
    refs.objRoughnessValue.textContent = value.toFixed(2);
    viewer.setSelectedMaterial('roughness', value);
  });
  refs.objMetalness.addEventListener('input', () => {
    const value = Number(refs.objMetalness.value);
    refs.objMetalnessValue.textContent = value.toFixed(2);
    viewer.setSelectedMaterial('metalness', value);
  });

  refs.transformGrid.addEventListener('input', (event) => {
    const input = event.target.closest('[data-prop]');
    if (!input) return;
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    viewer.setSelectedTransform(input.dataset.prop, input.dataset.axis, value);
  });

  refs.outliner.addEventListener('click', (event) => {
    const row = event.target.closest('[data-select-id]');
    if (row) viewer.select(row.dataset.selectId);
  });

  refs.clipName.addEventListener('input', () => {
    currentClip().name = refs.clipName.value;
  });
  refs.clipDuration.addEventListener('input', () => {
    const value = Number(refs.clipDuration.value);
    if (!Number.isFinite(value) || value <= 0) return;
    const clip = currentClip();
    clip.duration = Math.min(30, Math.max(0.1, value));
    if (state.currentTime > clip.duration) {
      state.currentTime = clip.duration;
      state.poseDraft = currentSample();
      viewer.setPose(state.poseDraft);
      syncPoseControls();
    }
    updateAnimationTimeUI();
    renderMarkers();
    renderAnimationMeta();
  });
  refs.clipLoop.addEventListener('click', () => {
    const clip = currentClip();
    clip.loop = !clip.loop;
    refs.clipLoop.setAttribute('aria-pressed', String(clip.loop));
    renderAnimationMeta();
  });

  refs.animPlay.addEventListener('click', () => setPlaying(!state.playing));
  refs.animAddKey.addEventListener('click', addKeyframe);
  refs.animDeleteKey.addEventListener('click', deleteKeyframe);
  refs.animScrub.addEventListener('input', () => {
    setPlaying(false);
    setCurrentTime(Number(refs.animScrub.value));
  });

  refs.poseX.addEventListener('input', () => {
    if (state.playing) setPlaying(false);
    setBoneAxis(0, Number(refs.poseX.value));
    refs.poseXValue.textContent = `${Math.round(Number(refs.poseX.value))}°`;
  });
  refs.poseY.addEventListener('input', () => {
    if (state.playing) setPlaying(false);
    setBoneAxis(1, Number(refs.poseY.value));
    refs.poseYValue.textContent = `${Math.round(Number(refs.poseY.value))}°`;
  });
  refs.poseZ.addEventListener('input', () => {
    if (state.playing) setPlaying(false);
    setBoneAxis(2, Number(refs.poseZ.value));
    refs.poseZValue.textContent = `${Math.round(Number(refs.poseZ.value))}°`;
  });
  refs.resetBone.addEventListener('click', () => {
    if (!state.poseDraft) state.poseDraft = currentSample();
    const pose = clonePose(state.poseDraft);
    pose[state.selectedBone] = [0, 0, 0];
    commitDraftPose(pose);
  });

  refs.modalRoot.addEventListener('click', (event) => {
    if (event.target.matches('[data-modal-backdrop]')) {
      closeModal();
      return;
    }
    if (event.target.closest('[data-close-modal]')) {
      closeModal();
      return;
    }
    const exportButton = event.target.closest('[data-export]');
    if (exportButton) {
      const kind = exportButton.dataset.export;
      if (kind === 'gltf' || kind === 'obj' || kind === 'mtl') exportModel(kind);
      if (kind === 'anim-r6') exportAnimation('R6');
      if (kind === 'anim-r15') exportAnimation('R15');
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (state.modal) closeModal();
      else closeInspector();
    }
  });
}

function initialize() {
  ensureClip('R6');
  ensureClip('R15');
  setupEventListeners();
  toggleSymmetry(true);
  setBrush('clay');
  syncBrushControls();
  document.querySelectorAll('.rig-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.rig === state.rigId);
  });
  setMode('object');
  viewer.addPrimitive('sculptOrb');
  renderSceneStats(viewer.getStats());
  renderOutliner();
}

initialize();
