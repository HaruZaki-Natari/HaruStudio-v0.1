export const ROBLOX_MESH_TRI_LIMIT = 20_000;
export const ROBLOX_MODEL_TRI_WARN = 120_000;

const isFiniteNumber = (value) => Number.isFinite(value);

function triangleAreaSq(a, b, c) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  return cx * cx + cy * cy + cz * cz;
}

/**
 * Validates a baked model snapshot before export.
 * Each object uses flat arrays in world space:
 * { name, positions: number[], normals: number[], indices: number[], color?: number[] }
 */
export function validateModel(objects, options = {}) {
  const maxTriangles = options.maxTriangles ?? ROBLOX_MESH_TRI_LIMIT;
  const errors = [];
  const warnings = [];
  const stats = { objects: objects.length, vertices: 0, triangles: 0, degenerate: 0 };

  objects.forEach((object, objectIndex) => {
    const label = object.name || `Object ${objectIndex + 1}`;
    const positions = object.positions ?? [];
    const normals = object.normals ?? [];
    const indices = object.indices ?? [];

    if (positions.length === 0 || indices.length === 0) {
      warnings.push(`${label}: ไม่มี geometry`);
      return;
    }
    if (positions.length % 3 !== 0) {
      errors.push(`${label}: positions ไม่ครบ 3 ค่า/vertex`);
      return;
    }
    if (normals.length !== 0 && normals.length !== positions.length) {
      errors.push(`${label}: จำนวน normals ไม่ตรงกับ positions`);
    }
    if (indices.length % 3 !== 0) {
      errors.push(`${label}: indices ไม่ครบ 3 ค่า/triangle`);
      return;
    }

    const vertexCount = positions.length / 3;
    const triangleCount = indices.length / 3;
    stats.vertices += vertexCount;
    stats.triangles += triangleCount;

    for (let i = 0; i < positions.length; i += 1) {
      if (!isFiniteNumber(positions[i])) {
        errors.push(`${label}: พิกัด vertex เป็น NaN/Infinity`);
        break;
      }
    }
    for (let i = 0; i < normals.length; i += 1) {
      if (!isFiniteNumber(normals[i])) {
        errors.push(`${label}: normal เป็น NaN/Infinity`);
        break;
      }
    }

    let badIndex = false;
    for (let i = 0; i < indices.length; i += 1) {
      const index = indices[i];
      if (!Number.isInteger(index) || index < 0 || index >= vertexCount) {
        errors.push(`${label}: index ${index} อยู่นอกช่วง vertex`);
        badIndex = true;
        break;
      }
    }
    if (badIndex) return;

    let degenerate = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const ai = indices[i] * 3;
      const bi = indices[i + 1] * 3;
      const ci = indices[i + 2] * 3;
      const a = [positions[ai], positions[ai + 1], positions[ai + 2]];
      const b = [positions[bi], positions[bi + 1], positions[bi + 2]];
      const c = [positions[ci], positions[ci + 1], positions[ci + 2]];
      if (triangleAreaSq(a, b, c) < 1e-16) degenerate += 1;
    }
    stats.degenerate += degenerate;
    if (degenerate > 0) {
      warnings.push(`${label}: มี ${degenerate.toLocaleString('en-US')} triangle ที่แบน/ซ้ำ`);
    }
    if (triangleCount > maxTriangles) {
      warnings.push(
        `${label}: ${triangleCount.toLocaleString('en-US')} tris เกิน limit ${maxTriangles.toLocaleString('en-US')} ต่อ MeshPart`,
      );
    }
    if (object.color && object.color.some((channel) => channel < 0 || channel > 1)) {
      warnings.push(`${label}: ค่าสีควรอยู่ในช่วง 0–1`);
    }
  });

  if (stats.triangles > ROBLOX_MODEL_TRI_WARN) {
    warnings.push(`ทั้ง scene มี ${stats.triangles.toLocaleString('en-US')} tris อาจหนักบนมือถือ`);
  }

  return {
    ok: errors.length === 0,
    robloxReady: errors.length === 0 && !warnings.some((warning) => warning.includes('เกิน limit')),
    errors,
    warnings,
    stats,
  };
}
