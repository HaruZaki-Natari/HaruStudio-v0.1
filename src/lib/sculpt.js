export const SCULPT_BRUSHES = [
  { id: 'clay', label: 'Clay', hint: 'ปั้นเพิ่มเนื้อตามแนวปกติ' },
  { id: 'smooth', label: 'Smooth', hint: 'เกลี่ยผิวให้เรียบ' },
  { id: 'grab', label: 'Grab', hint: 'ดึงกลุ่ม vertex ตามนิ้ว' },
  { id: 'inflate', label: 'Inflate', hint: 'พองผิวออกทั้งบริเวณ' },
  { id: 'crease', label: 'Crease', hint: 'บีบผิวเข้าหากึ่งกลางเพื่อทำร่อง' },
  { id: 'flatten', label: 'Flatten', hint: 'กดผิวให้แบนตามระนาบแปรง' },
];

function smoothstep(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

function normalize(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (length < 1e-9) return [0, 1, 0];
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function mirroredCenter(center) {
  return [-center[0], center[1], center[2]];
}

function buildWeights(positions, centers, radius) {
  const weights = new Float32Array(positions.length / 3);
  const safeRadius = Math.max(1e-5, radius);
  for (let vertex = 0; vertex < weights.length; vertex += 1) {
    const x = positions[vertex * 3];
    const y = positions[vertex * 3 + 1];
    const z = positions[vertex * 3 + 2];
    let best = 0;
    centers.forEach((center) => {
      const distance = Math.hypot(x - center[0], y - center[1], z - center[2]);
      if (distance < safeRadius) {
        const weight = smoothstep(1 - distance / safeRadius);
        if (weight > best) best = weight;
      }
    });
    weights[vertex] = best;
  }
  return weights;
}

/**
 * Applies one sculpt stamp in object-local space.
 * Mutates positions/normals arrays and returns the number of affected vertices.
 */
export function applyBrushInPlace(params) {
  const {
    positions,
    normals,
    indices,
    center,
    radius,
    strength = 0.5,
    brush = 'clay',
    drag = [0, 0, 0],
    symmetryX = false,
    hitNormal = [0, 1, 0],
  } = params;

  if (!positions?.length || !center || !(radius > 0)) return 0;
  const centers = [center];
  if (symmetryX && Math.abs(center[0]) > 1e-4) centers.push(mirroredCenter(center));
  const weights = buildWeights(positions, centers, radius);
  const affected = [];
  for (let vertex = 0; vertex < weights.length; vertex += 1) {
    if (weights[vertex] > 0.0001) affected.push(vertex);
  }
  if (affected.length === 0) return 0;

  const strengthClamped = Math.max(0, Math.min(1, strength));

  if (brush === 'smooth') {
    const sums = new Float32Array(positions.length);
    const counts = new Uint16Array(weights.length);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i];
      const b = indices[i + 1];
      const c = indices[i + 2];
      for (const [from, to] of [[a, b], [a, c], [b, a], [b, c], [c, a], [c, b]]) {
        if (weights[from] <= 0.0001) continue;
        sums[from * 3] += positions[to * 3];
        sums[from * 3 + 1] += positions[to * 3 + 1];
        sums[from * 3 + 2] += positions[to * 3 + 2];
        counts[from] += 1;
      }
    }
    affected.forEach((vertex) => {
      const count = counts[vertex];
      if (count === 0) return;
      const weight = weights[vertex];
      for (let axis = 0; axis < 3; axis += 1) {
        const average = sums[vertex * 3 + axis] / count;
        const current = positions[vertex * 3 + axis];
        positions[vertex * 3 + axis] = current + (average - current) * strengthClamped * 0.55 * weight;
      }
    });
    return affected.length;
  }

  affected.forEach((vertex) => {
    const index = vertex * 3;
    const weight = weights[vertex];
    const px = positions[index];
    const py = positions[index + 1];
    const pz = positions[index + 2];
    const vertexNormal = normals?.length === positions.length
      ? [normals[index], normals[index + 1], normals[index + 2]]
      : [0, 1, 0];

    if (brush === 'clay' || brush === 'inflate') {
      const amount = radius * (brush === 'clay' ? 0.12 : 0.2) * strengthClamped * weight;
      const normal = normalize(vertexNormal);
      positions[index] += normal[0] * amount;
      positions[index + 1] += normal[1] * amount;
      positions[index + 2] += normal[2] * amount;
      return;
    }

    if (brush === 'grab') {
      const amount = weight * strengthClamped;
      positions[index] += drag[0] * amount;
      positions[index + 1] += drag[1] * amount;
      positions[index + 2] += drag[2] * amount;
      return;
    }

    if (brush === 'crease') {
      let bestCenter = centers[0];
      let bestDistance = Infinity;
      centers.forEach((candidate) => {
        const distance = Math.hypot(px - candidate[0], py - candidate[1], pz - candidate[2]);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestCenter = candidate;
        }
      });
      let tx = bestCenter[0] - px;
      let ty = bestCenter[1] - py;
      let tz = bestCenter[2] - pz;
      const normal = normalize(vertexNormal);
      const alongNormal = tx * normal[0] + ty * normal[1] + tz * normal[2];
      tx -= normal[0] * alongNormal;
      ty -= normal[1] * alongNormal;
      tz -= normal[2] * alongNormal;
      const tangentLength = Math.hypot(tx, ty, tz);
      if (tangentLength > 1e-7) {
        const amount = Math.min(radius, tangentLength) * 0.35 * strengthClamped * weight;
        positions[index] += (tx / tangentLength) * amount;
        positions[index + 1] += (ty / tangentLength) * amount;
        positions[index + 2] += (tz / tangentLength) * amount;
      }
      return;
    }

    if (brush === 'flatten') {
      let planeNormal = normalize(hitNormal);
      let reference = center;
      if (symmetryX && Math.abs(px - (-center[0])) + Math.abs(py - center[1]) + Math.abs(pz - center[2])
        < Math.abs(px - center[0]) + Math.abs(py - center[1]) + Math.abs(pz - center[2])) {
        planeNormal = [-planeNormal[0], planeNormal[1], planeNormal[2]];
        reference = mirroredCenter(center);
      }
      const distance = (px - reference[0]) * planeNormal[0]
        + (py - reference[1]) * planeNormal[1]
        + (pz - reference[2]) * planeNormal[2];
      const amount = distance * 0.5 * strengthClamped * weight;
      positions[index] -= planeNormal[0] * amount;
      positions[index + 1] -= planeNormal[1] * amount;
      positions[index + 2] -= planeNormal[2] * amount;
    }
  });

  return affected.length;
}
