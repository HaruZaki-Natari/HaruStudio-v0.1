import { Capacitor, registerPlugin } from '@capacitor/core';
const HaruSaveFile = registerPlugin('HaruSaveFile');
const HaruMcp = registerPlugin('HaruMcp');
import { Viewer } from './viewer.js';
import { PRIMITIVES } from '../lib/primitives.js';
import { buildParticleCommand } from '../lib/vfx.js';
import { DEFAULT_ENVIRONMENT } from '../lib/environment.js';
import { processMcpMessage } from '../lib/mcp.js';
import { parseProjectFile, projectContentFingerprint, PROJECT_FILE_LIMIT } from '../lib/project-file.js';
import { buildAvatarCommand } from '../lib/avatar.js';
import { validateModel } from '../lib/validate.js';
import { buildGltf, buildGlb, base64FromBytes } from '../lib/gltf.js';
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
    refreshVfxSelection();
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
  if (!state.selection) refs.objDockTitle.textContent = stats.objects > 0 ? 'No object selected' : 'No objects';
}

const groupSelection = new Set();

function renderOutliner() {
  const fragment = document.createDocumentFragment();
  refs.outliner.replaceChildren(fragment);
  const currentId = viewer.selectedGroup ? null : (viewer.selected?.userData?.id ?? null);
  for (const group of viewer.groups || []) {
    const button = document.createElement('button'); button.type = 'button';
    button.className = `outliner-row group-row${viewer.selectedGroup === group ? ' is-active' : ''}`;
    button.textContent = `▣  ${group.name} (${group.children.length})`;
    button.onclick = () => { viewer.selectGroup(group.userData.groupId); document.querySelectorAll('.transform-btn').forEach((item) => item.classList.toggle('is-active', item.dataset.transform === viewer.transformMode)); renderOutliner(); };
    fragment.append(button);
  }
  const validIds = new Set(viewer.objects.map((object) => object.userData.id));
  for (const id of groupSelection) if (!validIds.has(id)) groupSelection.delete(id);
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
    const row = document.createElement('div'); row.className = 'outliner-check-row';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = groupSelection.has(object.userData.id);
    check.disabled = Boolean(object.parent?.userData?.isHaruGroup);
    check.setAttribute('aria-label', `Select ${object.name} for grouping`);
    check.onchange = () => { if (check.checked) groupSelection.add(object.userData.id); else groupSelection.delete(object.userData.id); };
    if (check.disabled) { groupSelection.delete(object.userData.id); button.classList.add('group-child'); }
    row.append(check, button); fragment.append(row);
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
    refs.sculptTarget.textContent = 'No object selected';
    refs.sculptDockTarget.textContent = 'Nothing selected';
    refs.sculptMeta.replaceChildren();
    refs.sculptHint.innerHTML = '<svg class="icon"><use href="#i-brush"></use></svg><p>Select an object in the viewport or outliner before sculpting</p>';
    return;
  }
  refs.sculptTarget.textContent = info.name;
  refs.sculptDockTarget.textContent = info.name;
  refs.sculptMeta.replaceChildren(
    makeMetaChip(`${formatNumber(info.vertices)} verts`),
    makeMetaChip(`${formatNumber(info.triangles)} tris`, info.triangles > 20000),
  );
  refs.sculptHint.innerHTML = '<svg class="icon"><use href="#i-brush"></use></svg><p>Choose a brush and drag on the model. Use two fingers to orbit.</p>';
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
  refs.inspectorTitle.textContent = mode === 'object' ? 'Model' : mode === 'sculpt' ? 'Sculpt' : 'Animation';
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
  showToast('Add a shape in Model mode before sculpting');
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
    showToast('Add a keyframe before playing', 'error');
    return;
  }
  state.playing = playing;
  if (playing) {
    const duration = Math.max(0.1, currentClip().duration);
    if (state.currentTime >= duration - 0.001) state.currentTime = 0;
  }
  refs.animPlay.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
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
    showToast('No keyframe near this time', 'error');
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
      refs.animPlay.setAttribute('aria-label', 'Play animation');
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
    await HaruSaveFile.save({ name: filename, data: textToBase64(text), mime });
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

async function downloadBinary(filename, bytes, mime) {
  if (Capacitor.isNativePlatform()) {
    await HaruSaveFile.save({ name: filename, data: base64FromBytes(bytes), mime });
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.rel = 'noopener';
  document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function snapshotForExport() {
  return viewer.snapshotModel();
}

async function exportModel(kind) {
  try {
    const snapshot = snapshotForExport();
    const validation = validateModel(snapshot);
    if (!validation.ok) {
      showToast(`Cannot export: ${validation.errors[0]}`, 'error');
      return;
    }
    if (snapshot.length === 0) {
      showToast('No model to export', 'error');
      return;
    }
    if (kind === 'glb') {
      await downloadBinary('haru-scene.glb', buildGlb(snapshot), 'model/gltf-binary');
      showToast('Exported haru-scene.glb');
    } else if (kind === 'gltf') {
      const text = buildGltf(snapshot);
      await downloadText('haru-scene.gltf', text, 'model/gltf+json');
      showToast('Exported haru-scene.gltf');
    } else {
      const built = buildObj(snapshot, { mtlName: 'haru-scene.mtl' });
      if (kind === 'mtl') {
        await downloadText('haru-scene.mtl', built.mtl, 'text/plain');
        showToast('Exported haru-scene.mtl');
      } else {
        await downloadText('haru-scene.obj', built.obj, 'text/plain');
        showToast('Exported OBJ; download the MTL separately if needed');
      }
    }
  } catch (error) {
    showToast(`Export failed: ${error.message}`, 'error');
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
    showToast(`Animation export failed: ${error.message}`, 'error');
  }
}

function exportSummaryChips(validation) {
  const chips = [
    `<span class="summary-chip">${formatNumber(validation.stats.objects)} objects</span>`,
    `<span class="summary-chip">${formatNumber(validation.stats.triangles)} tris</span>`,
    `<span class="summary-chip">${formatNumber(validation.stats.vertices)} verts</span>`,
  ];
  if (validation.robloxReady) {
    chips.push('<span class="summary-chip good">Within MeshPart triangle budget</span>');
  } else if (validation.ok) {
    chips.push('<span class="summary-chip warn">Mesh exceeds 20k triangles</span>');
  } else {
    chips.push('<span class="summary-chip warn">Cannot export</span>');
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
    notices.push(`<div class="notice error"><strong>Problems:</strong><ul>${modelValidation.errors.slice(0, 6).map((error) => `<li>${escapeHtml(error)}</li>`).join('')}</ul></div>`);
  }
  if (modelValidation.warnings.length > 0) {
    notices.push(`<div class="notice warn"><strong>Check before import:</strong><ul>${modelValidation.warnings.slice(0, 6).map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></div>`);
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
      : escapeHtml(result.validation.errors[0] ?? 'Not ready');
    return `
      <div class="inline-fields" style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05)">
        <div><div class="setting-title">${rig}</div><div class="setting-sub">${label}</div></div>
        <button type="button" class="secondary-btn small" data-export="anim-${rig.toLowerCase()}" ${result.validation.ok ? '' : 'disabled'}>Download</button>
      </div>`;
  }).join('');

  return `
    <div class="modal-backdrop" data-modal-backdrop>
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="export-modal-title">
        <header class="modal-head">
          <div>
            <div class="eyebrow">ROBLOX PIPELINE</div>
            <h2 class="modal-title" id="export-modal-title">Export for Roblox</h2>
            <p class="modal-sub">Import models through Studio’s 3D Importer. Compatibility must be verified in the target app.</p>
          </div>
          <button type="button" class="icon-btn" data-close-modal aria-label="Close">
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
                <div><h3>glTF 2.0</h3><span class="badge">Recommended</span></div>
              </div>
              <p>Geometry, materials and normals in one file. Check scale, materials and compatibility in Roblox Studio.</p>
              <div class="export-actions">
                <button type="button" class="primary-btn" data-export="glb" ${modelDisabled ? 'disabled' : ''}>.GLB</button>
                <button type="button" class="secondary-btn small" data-export="gltf" ${modelDisabled ? 'disabled' : ''}>.glTF</button>
              </div>
            </article>

            <article class="export-card">
              <div class="export-card-head">
                <span class="export-icon"><svg class="icon"><use href="#i-cube"></use></svg></span>
                <div><h3>Wavefront OBJ</h3></div>
              </div>
              <p>Standard geometry format. Download MTL separately; material support varies by importer.</p>
              <div class="export-actions">
                <button type="button" class="secondary-btn small" data-export="obj" ${modelDisabled ? 'disabled' : ''}>.OBJ</button>
                <button type="button" class="secondary-btn small" data-export="mtl" ${modelDisabled ? 'disabled' : ''}>.MTL</button>
              </div>
            </article>

            <article class="export-card wide">
              <div class="export-card-head">
                <span class="export-icon"><svg class="icon"><use href="#i-key"></use></svg></span>
                <div><h3>Legacy animation data (experimental)</h3></div>
              </div>
              <p>Export legacy project clips as .rbxmx. Import and rig compatibility have not been verified; the old rig editor has been removed from the workspace.</p>
              ${animRows}
            </article>
          </div>

          <div class="howto">
            <h3>Import guide</h3>
            <ol><li>In Roblox Studio, open File → Import and select your .glb, .gltf or .obj file.</li><li>Review scale, orientation and warnings before importing.</li><li>Legacy animation and Rustudio compatibility have not been verified.</li></ol>
          </div>
        </div>
        <footer class="modal-footer">
          <button type="button" class="secondary-btn" data-close-modal>Close</button>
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
  refs.modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal" role="dialog" aria-modal="true" aria-labelledby="help-modal-title"><header class="modal-head"><div><div class="eyebrow">HARU STUDIO v0.4 PREVIEW</div><h2 class="modal-title" id="help-modal-title">Your workspace</h2></div><button type="button" class="icon-btn" data-close-modal aria-label="Close">✕</button></header><div class="modal-body"><div class="help-section"><h3>Create & sculpt</h3><p>Add a part or Sculpt Orb in the Model inspector. Select Sculpt and drag on the surface. Use two fingers to look or pinch to zoom, and drag three fingers to pan. Use the movement pad while looking to fly.</p></div><div class="help-section"><h3>Save projects</h3><p>Use Save in the toolbar or Haru's shortcut menu. Your project is saved on this device only. Clearing app data removes it.</p></div><div class="help-section"><h3>Roblox rig tools</h3><p>Generate a script for creating a base rig or a player's avatar in Roblox Studio. This does not import the avatar into Haru. The old approximate rig editor is not available in this preview.</p></div><div class="help-section"><h3>Export</h3><p>Export models as glTF or OBJ and check them in Roblox Studio. Studio and Rustudio compatibility has not been verified. Legacy animation export is experimental.</p></div><div class="help-section"><h3>Settings & assistant</h3><p>Choose a theme, control the assistant, and configure experimental local MCP in Settings.</p></div></div><footer class="modal-footer"><button type="button" class="secondary-btn" data-close-modal>Done</button></footer></section></div>`;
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

  document.querySelectorAll('.transform-btn').forEach((button) => {
    button.addEventListener('click', () => {
      try { viewer.setTransformMode(button.dataset.transform); } catch (error) { showToast(error.message, 'error'); return; }
      document.querySelectorAll('.transform-btn').forEach((item) => item.classList.toggle('is-active', item === button));
      if (!viewer.selected && button.dataset.transform !== 'select') showToast('Select an object first');
    });
  });

  $('group-selected').addEventListener('click', () => { try { viewer.createGroup([...groupSelection]); groupSelection.clear(); renderOutliner(); showToast('Group created. Select it to move or rotate together.'); } catch (error) { showToast(error.message, 'error'); } });
  $('group-smaller').addEventListener('click', () => { try { viewer.scaleSelectedGroup(1 / 1.1); } catch (error) { showToast(error.message, 'error'); } });
  $('group-larger').addEventListener('click', () => { try { viewer.scaleSelectedGroup(1.1); } catch (error) { showToast(error.message, 'error'); } });
  $('ungroup-selected').addEventListener('click', () => { try { viewer.ungroupSelected(); renderOutliner(); showToast('Group separated'); } catch (error) { showToast(error.message, 'error'); } });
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
        if (viewer.selectedGroup) { showToast('Select an individual part to copy', 'error'); return; }
        if (!viewer.selected) {
          showToast('Select an object to duplicate', 'error');
          return;
        }
        viewer.duplicateSelected();
        showToast('Object duplicated');
      }
      if (action === 'delete') {
        if (viewer.selectedGroup) { showToast('Ungroup or select an individual part to delete', 'error'); return; }
        if (!viewer.selected) {
          showToast('Select an object to delete', 'error');
          return;
        }
        const name = viewer.selected.name;
        if (!confirm(`Delete ${name}? This cannot be undone.`)) return;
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
      if (kind === 'glb' || kind === 'gltf' || kind === 'obj' || kind === 'mtl') exportModel(kind);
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

// Only the native, authenticated loopback server calls this dispatcher.
window.__haruMcpDispatch = (request) => processMcpMessage(request, {
  getScene: () => ({ name: currentProjectName, objects: viewer.objects.map((object) => ({ id: object.userData.id, name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray().slice(0, 3), scale: object.scale.toArray() })), environment: viewer.environment }),
  listParts: () => Object.entries(PRIMITIVES).map(([kind, value]) => ({ kind, label: value.label, category: value.category })),
  addPart: (kind) => {
    if (!Object.hasOwn(PRIMITIVES, kind)) throw new Error('Unknown part kind; call list_parts first.');
    if (viewer.objects.length >= 500) throw new Error('Project object limit reached.');
    if (document.querySelector('.project-home') || viewer.mode !== 'object') throw new Error('Open the editor in Model mode before modifying the project.');
    const mesh = viewer.addPrimitive(kind);
    showToast(`MCP added ${mesh.name}. Save your project to keep it.`);
    return { id: mesh.userData.id, name: mesh.name, position: mesh.position.toArray(), saved: false };
  },
});

const PROJECT_PREFIX = 'haru.project.v1.';
let currentSlot = null;
let currentProjectName = 'Untitled Project';
let savedFingerprint = null;

function projectFingerprint() {
  return projectContentFingerprint(projectSnapshot());
}
function hasUnsavedChanges() {
  try { return savedFingerprint === null || projectFingerprint() !== savedFingerprint; }
  catch { return true; }
}

function projectSnapshot() {
  return { version: 1, name: currentProjectName, updated: new Date().toISOString(),
    environment: { ...viewer.environment }, groups: viewer.serializeGroups(), objects: viewer.serializeProject(), clips: [...state.clips.entries()], rigId: state.rigId };
}
function saveProject(preferredSlot = currentSlot) {
  const slot = preferredSlot ?? Array.from({ length: 12 }, (_, i) => i).find((i) => !localStorage.getItem(PROJECT_PREFIX + i));
  if (slot === undefined) throw new Error('All slots are full. Delete a slot first.');
  const payload = projectSnapshot();
  localStorage.setItem(PROJECT_PREFIX + slot, JSON.stringify(payload));
  currentSlot = slot;
  $('project-name').textContent = currentProjectName;
  savedFingerprint = projectFingerprint();
}

function openSaveDialog(onSaved = () => {}, onCancel = () => {}) {
  if (document.querySelector('.save-dialog-backdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop save-dialog-backdrop';
  backdrop.innerHTML = `<section class="modal save-dialog" role="dialog" aria-modal="true" aria-labelledby="save-title"><header class="modal-head"><div><div class="eyebrow">YOUR CREATIVE SPACE ✦</div><h2 class="modal-title" id="save-title">Save your project</h2><p class="modal-sub">Keep your work on this device, or create a separate save.</p></div><button type="button" class="icon-btn" data-save-cancel aria-label="Close">✕</button></header><form class="save-dialog-form"><label>Project name<input name="name" maxlength="80" autocomplete="off" required></label><label>Save destination<select name="slot"></select></label><p class="save-dialog-note">Projects are stored on this device. Make a backup before clearing app data or uninstalling.</p><p role="status" class="vfx-status"></p><div class="save-dialog-actions"><button class="secondary-btn" type="button" data-save-cancel>Cancel</button><button class="primary-btn" type="submit">Save project</button></div></form></section>`;
  const input = backdrop.querySelector('[name="name"]');
  const select = backdrop.querySelector('[name="slot"]');
  input.value = currentProjectName;
  const newOption = document.createElement('option'); newOption.value = 'new'; newOption.textContent = '＋ Create a new save'; select.append(newOption);
  for (let slot = 0; slot < 12; slot++) {
    const raw = localStorage.getItem(PROJECT_PREFIX + slot); if (!raw) continue;
    let name = 'Unreadable project'; try { name = JSON.parse(raw).name || 'Untitled Project'; } catch {}
    const option = document.createElement('option'); option.value = String(slot);
    option.textContent = `Replace: ${name}${slot === currentSlot ? ' (current)' : ''}`; select.append(option);
  }
  if (currentSlot !== null && localStorage.getItem(PROJECT_PREFIX + currentSlot)) select.value = String(currentSlot);
  const close = () => { backdrop.remove(); onCancel(); };
  backdrop.querySelectorAll('[data-save-cancel]').forEach((button) => { button.onclick = close; });
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(); });
  backdrop.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  backdrop.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    const slot = select.value === 'new' ? null : Number(select.value);
    if (slot !== null && !confirm('Replace the selected saved project? This cannot be undone.')) return;
    const previousName = currentProjectName;
    currentProjectName = input.value.trim().slice(0, 80) || 'Untitled Project';
    try { saveProject(slot); backdrop.remove(); showToast('Project saved on this device'); onSaved(); }
    catch (error) { currentProjectName = previousName; backdrop.querySelector('[role="status"]').textContent = `Could not save: ${error.message}`; }
  };
  document.body.append(backdrop);
  // Avoid opening the keyboard until the user explicitly taps the name field.
  select.focus({ preventScroll: true });
}

function confirmUnsaved(action) {
  if (!hasUnsavedChanges()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop save-dialog-backdrop';
    backdrop.innerHTML = `<section class="modal save-dialog" role="dialog" aria-modal="true" aria-labelledby="unsaved-title"><header class="modal-head"><div><div class="eyebrow">LET'S KEEP YOUR WORK SAFE ✦</div><h2 class="modal-title" id="unsaved-title">Unsaved changes</h2><p class="modal-sub" data-unsaved-message></p></div></header><div class="save-dialog-form"><p class="save-dialog-note">Save your project first, continue without saving, or stay here.</p><div class="save-dialog-actions"><button class="secondary-btn" data-choice="cancel">Stay here</button><button class="secondary-btn" data-choice="discard">Continue without saving</button><button class="primary-btn" data-choice="save">Save first</button></div></div></section>`;
    backdrop.querySelector('[data-unsaved-message]').textContent = action;
    const finish = (value) => { backdrop.remove(); resolve(value); };
    backdrop.querySelector('[data-choice="cancel"]').onclick = () => finish(false);
    backdrop.querySelector('[data-choice="discard"]').onclick = () => finish(true);
    backdrop.querySelector('[data-choice="save"]').onclick = () => { backdrop.remove(); openSaveDialog(() => resolve(true), () => resolve(false)); };
    backdrop.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); finish(false); } });
    document.body.append(backdrop);
    backdrop.querySelector('[data-choice="cancel"]').focus({ preventScroll: true });
  });
}

function openBackupDialog() {
  const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop save-dialog-backdrop';
  backdrop.innerHTML = `<section class="modal save-dialog" role="dialog" aria-modal="true" aria-labelledby="backup-title"><header class="modal-head"><div><div class="eyebrow">A SAFE COPY ✦</div><h2 class="modal-title" id="backup-title">Back up project</h2><p class="modal-sub">Save a .haru file you can open later.</p></div><button class="icon-btn" data-close aria-label="Close">✕</button></header><form class="save-dialog-form"><label>File name<input name="filename" maxlength="80" required></label><p class="save-dialog-note" data-project></p><p class="vfx-status" role="status"></p><div class="save-dialog-actions"><button class="secondary-btn" type="button" data-close>Cancel</button><button class="primary-btn" type="submit">Choose where to save</button></div></form></section>`;
  backdrop.querySelector('[name="filename"]').value = currentProjectName;
  backdrop.querySelector('[data-project]').textContent = `Backing up: ${currentProjectName}. This does not replace your saved project slot.`;
  const close = () => backdrop.remove(); backdrop.querySelectorAll('[data-close]').forEach((b) => b.onclick = close);
  backdrop.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  backdrop.querySelector('form').onsubmit = async (event) => {
    event.preventDefault();
    const button = backdrop.querySelector('[type="submit"]'); button.disabled = true;
    try { await downloadText(`${safeName(backdrop.querySelector('[name="filename"]').value, 'haru-project')}.haru`, JSON.stringify(projectSnapshot()), 'application/json'); close(); showToast('Backup saved'); }
    catch (error) { backdrop.querySelector('[role="status"]').textContent = `Backup not saved: ${error.message}`; button.disabled = false; }
  };
  document.body.append(backdrop); backdrop.querySelector('[data-close]').focus({ preventScroll: true });
}

function openLibrary(initial = false) {
  if (document.querySelector('.library-overlay')) return;
  const overlay = document.createElement('section');
  overlay.className = 'library-overlay';
  overlay.setAttribute('aria-label', 'Project library');
  overlay.classList.add('project-home');
  overlay.innerHTML = `<aside class="home-sidebar"><div class="home-brand"><img src="/haru-app-icon.png" alt=""><div><strong>haru<span>studio</span></strong><small>YOUR CREATIVE SPACE</small></div></div><div class="home-nav-label">WORKSPACE</div><button class="home-nav active" data-home="projects">▦ <span>Projects</span></button><button class="home-nav" data-home="settings">⚙ <span>Settings</span></button><div class="home-sidebar-bottom"><div class="home-status"><i></i> Ready to create</div><small>Haru Studio · v0.4 preview</small></div></aside>
    <div class="home-content"><header class="home-top"><span>YOUR WORKSPACE <b>/</b> PROJECTS</span><div class="home-top-actions"><button class="home-icon" data-home="settings" aria-label="Settings">⚙</button><button class="home-avatar" data-home="assistant" aria-label="Show bunny assistant"><img src="/haru-bunny.png" alt=""></button></div></header><div class="home-body"><div class="home-hero"><div class="hero-copy"><div class="hero-badge"><i></i> YOUR SPACE TO CREATE</div><h1>Make something<br><em>wonderful.</em></h1><p>From the first shape to the final detail.<br>Everything starts with an idea.</p><div class="library-actions"><button class="library-button primary" data-library="new">＋ &nbsp;New project</button><button class="library-button" data-library="close">Open editor ↗</button></div></div><div class="hero-decoration"><div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div><div class="hero-sphere"></div><span class="hero-star">✦</span><img src="/haru-bunny.png" alt="Haru bunny mascot"></div></div><div class="projects-heading"><div><div class="overline">YOUR CREATIONS</div><h2>Recent projects <span data-project-count>0</span></h2></div><div class="library-actions"><button class="library-button" data-library="backup">↓ &nbsp;Backup</button><button class="library-button" data-library="restore">↑ &nbsp;Open backup</button><button class="library-button" data-library="save">↥ &nbsp;Save current</button></div><input type="file" data-library="file" accept=".haru,.json,application/json" hidden></div><p class="library-hint home-storage">Stored on this device only. Clearing app data deletes projects.</p><div class="library-grid"></div><div class="home-footer"><span>MADE FOR LITTLE BIG IDEAS ✦</span><span>LOCAL WORKSPACE</span></div></div></div>`;
  document.body.appendChild(overlay);
  const grid = overlay.querySelector('.library-grid');
  const render = () => {
    grid.replaceChildren();
    for (let slot = 0; slot < 12; slot++) {
      const raw = localStorage.getItem(PROJECT_PREFIX + slot);
      if (!raw) continue;
      let project;
      try { project = JSON.parse(raw); } catch { project = { name: 'Unreadable project' }; }
      const card = document.createElement('article'); card.className = 'slot-card';
      const name = document.createElement('strong'); name.textContent = project.name || 'Untitled Project';
      const date = document.createElement('small'); date.textContent = project.updated ? new Date(project.updated).toLocaleString() : 'Unknown date';
      const controls = document.createElement('div'); controls.className = 'slot-buttons';
      const open = document.createElement('button'); open.className = 'library-button'; open.textContent = 'Open';
      open.onclick = async () => {
        if (!(await confirmUnsaved('Opening another project will replace the current workspace.'))) return;
        try {
          project = parseProjectFile(raw);
          viewer.restoreProject(project.objects, project.groups ?? []);
          viewer.setEnvironment(project.environment);
          state.clips = new Map(project.clips); ensureClip('R6'); ensureClip('R15');
          state.rigId = project.rigId === 'R15' ? 'R15' : 'R6';
          state.selectedBone = 'Head'; state.currentTime = 0; state.playing = false; state.poseDraft = null;
          currentSlot = slot; currentProjectName = project.name || 'Untitled Project'; $('project-name').textContent = currentProjectName;
          document.querySelectorAll('.rig-btn').forEach((button) => button.classList.toggle('is-active', button.dataset.rig === state.rigId));
          setMode('object'); savedFingerprint = projectFingerprint(); overlay.remove();
        } catch (error) { alert(`Could not open project: ${error.message}`); }
      };
      const remove = document.createElement('button'); remove.className = 'library-button'; remove.textContent = 'Delete';
      remove.onclick = () => { if (confirm(`Delete ${project.name || 'this project'} from this device?`)) { localStorage.removeItem(PROJECT_PREFIX + slot); if (currentSlot === slot) currentSlot = null; render(); } };
      controls.append(open, remove); card.append(name, date, controls); grid.append(card);
    }
    overlay.querySelector('[data-project-count]').textContent = String(grid.children.length);
    if (!grid.children.length) {
      const empty = document.createElement('div');
      empty.className = 'home-empty';
      empty.innerHTML = '<span class="home-empty-icon" aria-hidden="true">✧</span><div><strong>A little space for big ideas</strong><p>Your saved projects will be waiting here. Start a new one whenever you are ready.</p></div>';
      grid.append(empty);
    }
  };
  overlay.querySelectorAll('[data-home="settings"]').forEach((button) => { button.onclick = () => openSettings(); });
  overlay.querySelector('[data-home="assistant"]').onclick = () => { setBunnyVisible(true); overlay.remove(); };
  overlay.querySelector('[data-library="close"]').onclick = () => overlay.remove();
  overlay.querySelector('[data-library="save"]').onclick = () => openSaveDialog(render);
  overlay.querySelector('[data-library="backup"]').onclick = openBackupDialog;
  const fileInput = overlay.querySelector('[data-library="file"]');
  overlay.querySelector('[data-library="restore"]').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0]; if (!file) return; fileInput.value = '';
    try {
      if (file.size > PROJECT_FILE_LIMIT) throw new Error('Project file is too large (32 MB maximum)');
      const project = parseProjectFile(await file.text());
      if (!confirm(`Open backup \"${file.name}\"?`)) return;
      if (!(await confirmUnsaved('Opening this backup will replace the current workspace.'))) return;
      // restoreProject parses every mesh before swapping the scene.
      viewer.restoreProject(project.objects, project.groups ?? []);
      viewer.setEnvironment(project.environment);
      state.clips = new Map(project.clips); ensureClip('R6'); ensureClip('R15');
      state.rigId = project.rigId === 'R15' ? 'R15' : 'R6';
      state.selectedBone = 'Head'; state.currentTime = 0; state.playing = false; state.poseDraft = null;
      currentSlot = null; currentProjectName = String(project.name || 'Imported Project').slice(0, 80); $('project-name').textContent = currentProjectName;
      setMode('object'); savedFingerprint = null; overlay.remove(); showToast('Backup opened. Save it to a project slot.');
    } catch (error) { alert(`Could not open backup: ${error.message}`); }
  };
  overlay.querySelector('[data-library="new"]').onclick = async () => {
    if (!(await confirmUnsaved('Starting a new project will replace the current workspace.'))) return;
    viewer.restoreProject([]); viewer.setEnvironment(); state.clips = new Map(); ensureClip('R6'); ensureClip('R15');
    currentSlot = null; currentProjectName = 'Untitled Project'; $('project-name').textContent = currentProjectName;
    state.rigId = 'R6'; state.selectedBone = 'Head'; state.currentTime = 0; state.playing = false; state.poseDraft = null;
    document.querySelectorAll('.rig-btn').forEach((button) => button.classList.toggle('is-active', button.dataset.rig === state.rigId));
    setMode('object'); savedFingerprint = projectFingerprint(); overlay.remove();
  };
  render();
}

const SETTINGS_KEY = 'haru.settings.v1';
function getSettings() {
  try { return { theme: 'rose', bunny: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { theme: 'rose', bunny: true }; }
}
function updateSettings(patch) {
  const settings = { ...getSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  applySettings(settings);
}
function applySettings(settings = getSettings()) {
  document.documentElement.dataset.theme = ['rose', 'lavender', 'ocean'].includes(settings.theme) ? settings.theme : 'rose';
  const bunny = $('haru-assistant'); if (bunny) bunny.hidden = !settings.bunny;
}
function setBunnyVisible(visible) { updateSettings({ bunny: visible }); }

function openSettings() {
  if (document.querySelector('.settings-screen')) return;
  const overlay = document.createElement('section'); overlay.className = 'settings-screen';
  overlay.innerHTML = `<div class="settings-card"><div class="settings-head"><div><div class="overline">MAKE IT YOURS</div><h1>Settings</h1><p>Customize your creative space.</p></div><button class="home-icon" data-setting="close" aria-label="Close settings">✕</button></div><div class="settings-section"><div><h2>Color theme</h2><p>Choose an accent for your workspace.</p></div><div class="theme-choices"><button data-theme-choice="rose"><i></i>Rose</button><button data-theme-choice="lavender"><i></i>Lavender</button><button data-theme-choice="ocean"><i></i>Ocean</button></div></div><div class="settings-section setting-inline"><div><h2>Haru assistant</h2><p>Show the bunny in your workspace. Tap or hold for shortcuts.</p></div><button class="library-button" data-setting="bunny"></button></div><div class="settings-section mcp-settings"><div><div class="settings-title-row"><h2>MCP connections</h2><span class="coming-soon">EXPERIMENTAL</span></div><p>Allow a local MCP client to read this project and add parts while the app is open. Only enable for clients you trust.</p><p>Local device only. A client on another device needs a secure tunnel or USB port forwarding; cloud AI services cannot reach this local address directly.</p></div><label>Server address<input data-mcp-url readonly></label><label>Access token<input data-mcp-token type="password" readonly autocomplete="off"></label><div class="library-actions"><button class="library-button primary" data-mcp-start>Start server</button><button class="library-button" data-mcp-stop>Stop</button><button class="library-button" data-mcp-show>Show token</button><button class="library-button" data-mcp-copy>Copy token</button><button class="library-button" data-mcp-token-reset>New token</button><button class="library-button" data-mcp-url-reset>New address</button></div><p data-mcp-status role="status">Checking availability…</p></div><div class="settings-section"><h2>Project storage</h2><p>Projects are saved manually on this device. Clearing browser or app data removes them.</p></div></div>`;
  document.body.appendChild(overlay);
  const refresh = () => {
    const settings = getSettings();
    overlay.querySelector('[data-setting="bunny"]').textContent = settings.bunny ? 'Hide assistant' : 'Show assistant';
    overlay.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('selected', b.dataset.themeChoice === settings.theme));
  };
  overlay.querySelector('[data-setting="close"]').onclick = () => overlay.remove();
  overlay.querySelector('[data-setting="bunny"]').onclick = () => { setBunnyVisible(!getSettings().bunny); refresh(); };
  overlay.querySelectorAll('[data-theme-choice]').forEach((b) => b.onclick = () => { updateSettings({ theme: b.dataset.themeChoice }); refresh(); });
  const mcpSection = overlay.querySelector('.mcp-settings');
  const statusText = mcpSection.querySelector('[data-mcp-status]');
  const updateMcp = (status) => {
    mcpSection.querySelector('[data-mcp-url]').value = status.url;
    mcpSection.querySelector('[data-mcp-token]').value = status.token;
    statusText.textContent = status.running ? 'Running on this device only. Server stops when the app leaves the foreground.' : 'Stopped. Existing address and token are kept until you reset them.';
  };
  const reportMcp = (error) => { statusText.textContent = `MCP error: ${error.message || error}`; };
  if (Capacitor.getPlatform() !== 'android') {
    statusText.textContent = 'Experimental MCP server is only available in the Android app.';
    mcpSection.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  } else {
    HaruMcp.getStatus().then(updateMcp).catch(reportMcp);
    mcpSection.querySelector('[data-mcp-start]').onclick = async () => {
      if (!confirm('Start a local MCP server? Anyone with your token and access to this device connection can read the project and add parts.')) return;
      try { updateMcp(await HaruMcp.start()); } catch (error) { reportMcp(error); }
    };
    mcpSection.querySelector('[data-mcp-stop]').onclick = async () => { try { updateMcp(await HaruMcp.stop()); } catch (error) { reportMcp(error); } };
    mcpSection.querySelector('[data-mcp-token-reset]').onclick = async () => {
      if (!confirm('Generate a new token? Existing clients will stop working.')) return;
      try { updateMcp(await HaruMcp.rotateToken()); } catch (error) { reportMcp(error); }
    };
    mcpSection.querySelector('[data-mcp-url-reset]').onclick = async () => {
      if (!confirm('Generate a new local address? Existing clients will need to reconnect.')) return;
      try { updateMcp(await HaruMcp.rotateAddress()); } catch (error) { reportMcp(error); }
    };
    mcpSection.querySelector('[data-mcp-show]').onclick = (event) => {
      const field = mcpSection.querySelector('[data-mcp-token]');
      field.type = field.type === 'password' ? 'text' : 'password';
      event.currentTarget.textContent = field.type === 'password' ? 'Show token' : 'Hide token';
    };
    mcpSection.querySelector('[data-mcp-copy]').onclick = async () => {
      try { await navigator.clipboard.writeText(mcpSection.querySelector('[data-mcp-token]').value); statusText.textContent = 'Token copied. Keep it private.'; }
      catch { statusText.textContent = 'Could not copy. Show and copy the token manually.'; }
    };
  }
  refresh();
}
function initBunny() {
  const shell = document.createElement('div'); shell.id = 'haru-assistant'; shell.className = 'bunny-assistant';
  shell.innerHTML = `<div class="bunny-menu" hidden><div class="bunny-menu-title">Hi, I'm Haru <span>✦</span></div><p>What shall we make?</p><button data-bunny="save">↥ &nbsp; Save project</button><button data-bunny="sculpt">◉ &nbsp; Add sculpt orb</button><button data-bunny="frame">⌾ &nbsp; Frame selection</button><button data-bunny="rig">◇ &nbsp; Roblox rig tools</button><button data-bunny="hide">× &nbsp; Hide assistant</button></div><button class="bunny-trigger" type="button" aria-label="Open Haru assistant shortcuts" aria-expanded="false"><img src="/haru-bunny.png" alt=""><span class="bunny-online"></span></button>`;
  document.body.appendChild(shell); const trigger = shell.querySelector('.bunny-trigger'); const menu = shell.querySelector('.bunny-menu');
  const face = trigger.querySelector('img');
  // Preload all expressions so a tap never waits for the image to download.
  ['/haru-bunny-happy.png', '/haru-bunny-curious.png'].forEach((src) => { const image = new Image(); image.src = src; });
  let timer = null, faceTimer = null, openedByHold = false;
  const expression = (name) => { face.src = name === 'happy' ? '/haru-bunny-happy.png' : name === 'curious' ? '/haru-bunny-curious.png' : '/haru-bunny.png'; };
  const react = (name, duration = 1600) => {
    clearTimeout(faceTimer); expression(name); shell.classList.remove('bunny-react');
    void shell.offsetWidth; shell.classList.add('bunny-react');
    faceTimer = setTimeout(() => expression(menu.hidden ? 'neutral' : 'curious'), duration);
  };
  const showMenu = () => { menu.hidden = false; trigger.setAttribute('aria-expanded', 'true'); expression('curious'); };
  const hideMenu = () => { menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); expression('neutral'); };
  trigger.addEventListener('pointerdown', () => { openedByHold = false; react('happy', 650); timer = setTimeout(() => { openedByHold = true; showMenu(); }, 500); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((event) => trigger.addEventListener(event, () => clearTimeout(timer)));
  trigger.addEventListener('click', () => { if (openedByHold) return; if (menu.hidden) showMenu(); else hideMenu(); });
  trigger.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideMenu(); });
  shell.querySelectorAll('[data-bunny]').forEach((button) => button.onclick = () => {
    hideMenu();
    if (button.dataset.bunny === 'hide') { setBunnyVisible(false); return; }
    if (button.dataset.bunny === 'frame') { viewer.frameSelected(); react('happy'); }
    if (button.dataset.bunny === 'rig') { openAvatarTools(); react('curious'); }
    if (button.dataset.bunny === 'sculpt') { viewer.addPrimitive('sculptOrb'); setMode('sculpt'); react('happy'); }
    if (button.dataset.bunny === 'save') openSaveDialog(() => react('happy'));
  });
  applySettings();
}

function openAvatarTools() {
  const overlay = document.createElement('section'); overlay.className = 'library-overlay';
  overlay.innerHTML = `<aside class="library-sidebar"><div class="library-logo"><span>●</span> HARU<br>STUDIO</div><p>ROBLOX AVATAR</p></aside><div class="library-main"><div class="library-heading"><div><h1>Roblox avatar</h1><p class="library-hint">Generate a standard R6 or R15 base rig in Roblox Studio, or enter a player username / ID to request their appearance.</p></div><button class="library-button" data-action="close">Back to editor</button></div><div class="vfx-form"><label>Username or user ID (optional)<input name="identifier" type="text" placeholder="Leave empty for a base rig" maxlength="20"></label><label>Rig type<select name="rig"><option>R15</option><option>R6</option></select></label></div><p class="library-hint">Export or copy the script, then run it in the Roblox Studio Command Bar. Network access and avatar asset permissions are required. This does not import the avatar into Haru Studio or Rustudio.</p><div class="library-actions"><button class="library-button primary" data-action="download">Export .lua</button><button class="library-button" data-action="copy">Copy script</button></div><p class="library-hint" role="status"></p></div>`;
  document.body.appendChild(overlay);
  const command = () => buildAvatarCommand(overlay.querySelector('[name="identifier"]').value, overlay.querySelector('[name="rig"]').value);
  const status = overlay.querySelector('[role="status"]');
  overlay.querySelector('[data-action="close"]').onclick = () => overlay.remove();
  overlay.querySelector('[data-action="download"]').onclick = async () => { try { await downloadText('haru-avatar.lua', command(), 'text/plain'); status.textContent = 'Script ready. Paste it into the Roblox Studio Command Bar.'; } catch (e) { status.textContent = e.message; } };
  overlay.querySelector('[data-action="copy"]').onclick = async () => { try { await navigator.clipboard.writeText(command()); status.textContent = 'Copied. Paste it into the Roblox Studio Command Bar.'; } catch (e) { status.textContent = `Copy failed: ${e.message}. Use Export instead.`; } };
}

function openEnvironment() {
  const existing = document.querySelector('.environment-drawer');
  if (existing) { existing.remove(); return; }
  const panel = document.createElement('section');
  panel.className = 'vfx-drawer environment-drawer';
  panel.setAttribute('aria-label', 'Project lighting');
  panel.innerHTML = `<header class="vfx-drawer-head"><div><span class="overline">YOUR PROJECT ✦</span><h2>Lighting & atmosphere</h2></div><button class="home-icon" data-env-close aria-label="Close lighting">✕</button></header>
  <div class="vfx-drawer-body"><p class="library-hint">Set the mood of your scene. Save your project to keep these settings. Lighting is a Haru preview and is not included in model exports.</p>
  <div class="vfx-form vfx-compact"><label>Time of day <output data-time></output><input name="time" type="range" min="0" max="24" step="0.25"></label><label>Brightness<input name="brightness" type="range" min="0" max="3" step="0.05"></label>
  <label>Exposure<input name="exposure" type="range" min="0.1" max="3" step="0.05"></label><label>Ambient light<input name="ambient" type="range" min="0" max="3" step="0.05"></label>
  <label>Shadows<input name="shadowsEnabled" type="checkbox"></label><label>Shadow strength<input name="shadowStrength" type="range" min="0" max="1" step="0.05"></label><label>Shadow quality<select name="shadowQuality"><option value="512">Low · faster</option><option value="1024">Medium</option><option value="2048">High · slower</option></select></label>
  <label>Light color<input name="lightColor" type="color"></label><label>Sky color<input name="skyColor" type="color"></label><label>Fog color<input name="fogColor" type="color"></label><label>Fog<input name="fogEnabled" type="checkbox"></label><label>Fog start<input name="fogNear" type="number" min="0" max="500"></label><label>Fog end<input name="fogFar" type="number" min="1" max="1000"></label></div>
  <div class="vfx-actions"><button class="library-button" data-env-reset>Reset to daylight</button></div><p class="vfx-status" role="status"></p></div>`;
  document.body.appendChild(panel);
  const fill = () => {
    for (const el of panel.querySelectorAll('input, select')) {
      if (el.type === 'checkbox') el.checked = viewer.environment[el.name];
      else el.value = viewer.environment[el.name];
    }
    const hour = viewer.environment.time;
    panel.querySelector('[data-time]').textContent = `${String(Math.floor(hour % 24)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;
  };
  panel.addEventListener('input', (event) => {
    const input = event.target; if (!input.name) return;
    const value = input.type === 'checkbox' ? input.checked : input.type === 'color' ? input.value : Number(input.value);
    try { viewer.setEnvironment({ ...viewer.environment, [input.name]: value }); panel.querySelector('[role="status"]').textContent = ''; if (input.name === 'time') fill(); }
    catch (error) { panel.querySelector('[role="status"]').textContent = error.message; }
  });
  panel.querySelector('[data-env-close]').onclick = () => panel.remove();
  panel.querySelector('[data-env-reset]').onclick = () => { viewer.setEnvironment(DEFAULT_ENVIRONMENT); fill(); };
  fill();
}

function refreshVfxSelection() {
  const panel = document.querySelector('.particle-drawer');
  if (!panel) return;
  const selected = viewer.selectedGroup ? null : viewer.selected;
  panel.querySelector('[data-vfx="target"]').textContent = selected ? selected.name : 'No part selected';
  panel.querySelector('[data-vfx="target-state"]').textContent = selected
    ? (selected.userData.particleEffect ? 'Particle effect attached' : 'Ready to add an effect')
    : 'Tap a part in the scene, or create a block below.';
  panel.querySelectorAll('[data-vfx-needs-part]').forEach((button) => { button.disabled = !selected; });
  const effect = selected?.userData.particleEffect || { rate: 30, lifetime: 2, speed: 5, size: 1, transparency: 0, spread: 0, accelerationY: 0, color: '#ff80aa', texture: '' };
  for (const input of panel.querySelectorAll('[data-vfx-field]')) input.value = effect[input.name] ?? (input.name === 'texture' ? '' : 0);
  panel.querySelector('[data-vfx="status"]').textContent = '';
}

function openVfx() {
  const existing = document.querySelector('.particle-drawer');
  if (existing) { existing.remove(); return; }
  const panel = document.createElement('section');
  panel.className = 'vfx-drawer particle-drawer';
  panel.setAttribute('aria-label', 'Particle effects');
  panel.innerHTML = `<header class="vfx-drawer-head"><div><span class="overline">CREATE SOMETHING MAGICAL ✦</span><h2>Particle effects</h2></div><button class="home-icon" data-vfx="close" aria-label="Close effects">✕</button></header>
    <div class="vfx-drawer-body"><div class="vfx-target-card"><span>01 &nbsp; SELECT A PART</span><strong data-vfx="target"></strong><p data-vfx="target-state"></p><button class="library-button" data-vfx="block">＋ Create block</button></div>
    <div class="vfx-step">02 &nbsp; CUSTOMIZE YOUR PARTICLES</div><div class="vfx-form vfx-compact">
      <label>Rate / second<input data-vfx-field name="rate" type="number" min="0" max="400" step="1"></label>
      <label>Lifetime · seconds<input data-vfx-field name="lifetime" type="number" min="0.01" max="20" step="0.1"></label>
      <label>Speed<input data-vfx-field name="speed" type="number" min="0" max="1000" step="0.1"></label>
      <label>Size<input data-vfx-field name="size" type="number" min="0" max="100" step="0.1"></label>
      <label>Transparency<input data-vfx-field name="transparency" type="number" min="0" max="1" step="0.05"></label>
      <label>Spread · degrees<input data-vfx-field name="spread" type="number" min="0" max="180" step="1"></label>
      <label>Vertical acceleration<input data-vfx-field name="accelerationY" type="number" min="-1000" max="1000" step="0.1"></label>
      <label>Color<input data-vfx-field name="color" type="color"></label>
      <label>Roblox texture ID · optional<input data-vfx-field name="texture" inputmode="numeric" placeholder="Default texture"></label></div>
    <div class="vfx-actions"><button class="library-button primary" data-vfx="apply" data-vfx-needs-part>✦ Add / update effect</button><button class="library-button" data-vfx="remove" data-vfx-needs-part>Remove</button></div>
    <p class="library-hint">The dots are an approximate preview. One effect per part. Texture is not shown in the preview. Save your project to keep the settings.</p>
    <div class="vfx-step">03 &nbsp; USE IN ROBLOX STUDIO</div><p class="library-hint">GLB and OBJ contain the model only, not particles. Select the corresponding part in Roblox Studio and run this script in the Command Bar.</p>
    <div class="vfx-actions"><button class="library-button" data-vfx="download" data-vfx-needs-part>Export .lua</button><button class="library-button" data-vfx="copy" data-vfx-needs-part>Copy script</button></div><p class="vfx-status" data-vfx="status" role="status"></p></div>`;
  document.body.appendChild(panel);
  const values = () => Object.fromEntries([...panel.querySelectorAll('[data-vfx-field]')].map((input) => [input.name, input.value]));
  const status = panel.querySelector('[data-vfx="status"]');
  panel.querySelector('[data-vfx="close"]').onclick = () => panel.remove();
  panel.querySelector('[data-vfx="block"]').onclick = () => { setMode('object'); viewer.addPrimitive('box'); };
  panel.querySelector('[data-vfx="apply"]').onclick = () => { try { viewer.setParticleEffect(viewer.selected, values()); refreshVfxSelection(); status.textContent = 'Effect added. Remember to save your project.'; } catch (e) { status.textContent = e.message; } };
  panel.querySelector('[data-vfx="remove"]').onclick = () => { viewer.setParticleEffect(viewer.selected, null); refreshVfxSelection(); status.textContent = 'Effect removed. Remember to save your project.'; };
  const command = () => { const effect = viewer.selected?.userData.particleEffect; if (!effect) throw new Error('Add an effect to this part first.'); return buildParticleCommand(effect); };
  panel.querySelector('[data-vfx="download"]').onclick = async () => { try { await downloadText('haru-particles.lua', command(), 'text/plain'); status.textContent = 'Script saved. Select the corresponding part in Roblox Studio before running it.'; } catch (e) { status.textContent = e.message; } };
  panel.querySelector('[data-vfx="copy"]').onclick = async () => { try { await navigator.clipboard.writeText(command()); status.textContent = 'Copied. Select the corresponding part in Roblox Studio before running it.'; } catch (e) { status.textContent = `Copy failed: ${e.message}`; } };
  refreshVfxSelection();
}

function renderShapeLibrary() {
  refs.addGrid.replaceChildren();
  let group = '';
  for (const [id, primitive] of Object.entries(PRIMITIVES)) {
    if (primitive.category !== group) {
      group = primitive.category;
      const heading = document.createElement('div'); heading.className = 'add-category'; heading.textContent = group;
      refs.addGrid.append(heading);
    }
    const button = document.createElement('button'); button.type = 'button'; button.className = 'add-btn'; button.dataset.add = id;
    const icon = document.createElement('span'); icon.className = 'shape-icon'; icon.setAttribute('aria-hidden', 'true');
    icon.textContent = ({ 'Sculpt bases': '◉', Parts: '▣', Geometric: '◇', Curves: '◌', Surfaces: '▱' })[group] || '◇';
    const label = document.createElement('span'); label.textContent = primitive.label;
    button.append(icon, label); refs.addGrid.append(button);
  }
}

function setupMovementPad() {
  const pad = $('movement-pad'); const thumb = pad.querySelector('.movement-thumb'); let activeId = null;
  const reset = () => { activeId = null; viewer.setMoveInput(0, 0); thumb.style.transform = 'translate(-50%, -50%)'; };
  const update = (event) => {
    const rect = pad.getBoundingClientRect(); const radius = Math.max(1, rect.width * .32);
    let x = (event.clientX - (rect.left + rect.width / 2)) / radius;
    let y = (event.clientY - (rect.top + rect.height / 2)) / radius;
    const magnitude = Math.hypot(x, y); if (magnitude > 1) { x /= magnitude; y /= magnitude; }
    if (magnitude < .08) { x = 0; y = 0; }
    viewer.setMoveInput(x, y);
    thumb.style.transform = `translate(calc(-50% + ${x * radius}px), calc(-50% + ${y * radius}px))`;
  };
  pad.addEventListener('pointerdown', (event) => {
    if (activeId !== null) return;
    event.preventDefault(); activeId = event.pointerId; pad.setPointerCapture(event.pointerId); update(event);
  });
  pad.addEventListener('pointermove', (event) => { if (event.pointerId === activeId) { event.preventDefault(); update(event); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => pad.addEventListener(type, (event) => { if (event.pointerId === activeId) reset(); }));
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
}

function initialize() {
  ensureClip('R6');
  ensureClip('R15');
  renderShapeLibrary();
  setupEventListeners();
  setupMovementPad();
  toggleSymmetry(true);
  setBrush('clay');
  syncBrushControls();
  document.querySelectorAll('.rig-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.rig === state.rigId);
  });
  setMode('object');
  renderSceneStats(viewer.getStats());
  renderOutliner();
  const goToProjects = async () => { if (await confirmUnsaved('Return to Projects? Your current workspace will remain open until you start or open another project.')) openLibrary(); };
  $('projects-btn').addEventListener('click', goToProjects);
  $('mobile-projects-btn').addEventListener('click', goToProjects);
  $('vfx-btn').addEventListener('click', openVfx);
  $('environment-btn').addEventListener('click', openEnvironment);
  $('avatar-btn').addEventListener('click', openAvatarTools);
  $('rig-tools-btn').addEventListener('click', openAvatarTools);
  $('settings-btn').addEventListener('click', openSettings);
  $('quick-save-btn').addEventListener('click', () => openSaveDialog());
  initBunny();
  savedFingerprint = projectFingerprint();
  openLibrary(true);
}

initialize();
