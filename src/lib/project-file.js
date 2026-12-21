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
  for (const object of project.objects) {
    if (!object || !object.geometry?.data?.attributes?.position || !vector(object.position) || !vector(object.rotation) || !vector(object.scale)) throw new Error('Invalid object in project');
    if (!Number.isFinite(object.color) || !Number.isFinite(object.roughness) || !Number.isFinite(object.metalness)) throw new Error('Invalid object material');
  }
  for (const entry of project.clips) {
    if (!Array.isArray(entry) || entry.length !== 2 || !['R6', 'R15'].includes(entry[0]) || !entry[1] || entry[1].rig !== entry[0] || !Array.isArray(entry[1].keyframes)) throw new Error('Invalid animation data');
  }
  return project;
}
