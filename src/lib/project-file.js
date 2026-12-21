import { validateEnvironment } from './environment.js';
export const PROJECT_FILE_LIMIT = 32 * 1024 * 1024;

/** Check the envelope before any data can replace the current scene. */
export function parseProjectFile(text) {
  if (typeof text !== 'string' || text.length > PROJECT_FILE_LIMIT) throw new Error('Project file is too large');
  let project;
  try { project = JSON.parse(text); } catch { throw new Error('Invalid project file'); }
  if (!project || project.version !== 1 || !Array.isArray(project.objects) || !Array.isArray(project.clips)) throw new Error('Unsupported project format');
  if (project.objects.length > 500 || project.clips.length > 2) throw new Error('Project exceeds supported limits');
  const vector = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
  if (project.environment !== undefined) validateEnvironment(project.environment);
  const groups = project.groups ?? [];
  if (!Array.isArray(groups) || groups.length > 250) throw new Error('Invalid project groups');
  const groupIds = new Set();
  for (const group of groups) {
    if (!group || typeof group.id !== 'string' || !group.id || group.id.length > 100 || groupIds.has(group.id) || typeof group.name !== 'string' || group.name.length > 100 || !vector(group.position) || !vector(group.rotation) || !vector(group.scale) || (group.scale[0] < 0.01 || group.scale[0] > 100 || group.scale.some((v) => Math.abs(v - group.scale[0]) > 1e-8))) throw new Error('Invalid project group');
    groupIds.add(group.id);
  }
  for (const object of project.objects) {
    if (object?.groupId !== undefined && (typeof object.groupId !== 'string' || !groupIds.has(object.groupId))) throw new Error('Invalid group reference');
    if (!object || !object.geometry?.data?.attributes?.position || !vector(object.position) || !vector(object.rotation) || !vector(object.scale)) throw new Error('Invalid object in project');
    if (!Number.isFinite(object.color) || !Number.isFinite(object.roughness) || !Number.isFinite(object.metalness)) throw new Error('Invalid object material');
  }
  for (const entry of project.clips) {
    if (!Array.isArray(entry) || entry.length !== 2 || !['R6', 'R15'].includes(entry[0]) || !entry[1] || entry[1].rig !== entry[0] || !Array.isArray(entry[1].keyframes)) throw new Error('Invalid animation data');
  }
  return project;
}

/** Stable across generated geometry UUIDs and timestamps, but sensitive to project edits. */
export function projectContentFingerprint(project) {
  const { updated, objects, ...rest } = project;
  return JSON.stringify({ ...rest, objects: objects.map((object) => {
    const { uuid, ...geometry } = object.geometry;
    return { ...object, geometry };
  }) });
}
