const fmt = (value) => {
  const rounded = Math.abs(value) < 1e-7 ? 0 : value;
  return rounded.toFixed(6).replace(/\.?0+$/, '') || '0';
};

export function safeName(name, fallback = 'mesh') {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function faceNormal(a, b, c) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const length = Math.hypot(nx, ny, nz);
  return length > 1e-12 ? [nx / length, ny / length, nz / length] : [0, 1, 0];
}

/**
 * Builds a Wavefront OBJ + MTL pair from a baked model snapshot.
 * Coordinates are right-handed Y-up, one unit equals one Roblox stud.
 */
export function buildObj(objects, options = {}) {
  const mtlName = options.mtlName ?? 'scene.mtl';
  const usedNames = new Set();
  const lines = [
    '# Haru Studio v0.1 — Roblox-ready OBJ',
    '# Units: 1 unit = 1 Roblox stud, Y-up',
    `mtllib ${mtlName}`,
    '',
  ];
  const mtl = ['# Haru Studio v0.1 — material library', ''];
  let vertexCursor = 1;

  objects.forEach((object, objectIndex) => {
    const name = safeName(object.name, `Object_${objectIndex + 1}`);
    let unique = name;
    let suffix = 2;
    while (usedNames.has(unique)) {
      unique = `${name}_${suffix}`;
      suffix += 1;
    }
    usedNames.add(unique);
    const material = `mat_${unique}`;

    lines.push(`o ${unique}`, `usemtl ${material}`);
    const positions = object.positions;
    const normals = object.normals;
    const indices = object.indices;

    for (let i = 0; i < indices.length; i += 3) {
      const cornerIndices = [indices[i], indices[i + 1], indices[i + 2]];
      const corners = cornerIndices.map((index) => [
        positions[index * 3],
        positions[index * 3 + 1],
        positions[index * 3 + 2],
      ]);
      const fallbackNormal = faceNormal(corners[0], corners[1], corners[2]);
      corners.forEach((point, corner) => {
        lines.push(`v ${fmt(point[0])} ${fmt(point[1])} ${fmt(point[2])}`);
        const hasNormal = normals && normals.length === positions.length;
        const normal = hasNormal
          ? [normals[cornerIndices[corner] * 3], normals[cornerIndices[corner] * 3 + 1], normals[cornerIndices[corner] * 3 + 2]]
          : fallbackNormal;
        lines.push(`vn ${fmt(normal[0])} ${fmt(normal[1])} ${fmt(normal[2])}`);
      });
    }

    for (let i = 0; i < indices.length; i += 3) {
      const a = vertexCursor;
      const b = vertexCursor + 1;
      const c = vertexCursor + 2;
      lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
      vertexCursor += 3;
    }
    lines.push('');

    const color = object.colorSrgb ?? object.color ?? [0.75, 0.75, 0.78];
    const metallic = object.metallic ?? 0;
    const roughness = object.roughness ?? 0.55;
    mtl.push(`newmtl ${material}`);
    mtl.push(`Kd ${fmt(color[0])} ${fmt(color[1])} ${fmt(color[2])}`);
    mtl.push('Ka 0 0 0');
    mtl.push('Ks 1 1 1');
    mtl.push(`Ns ${fmt(Math.max(1, (1 - roughness) * 900))}`);
    mtl.push(`Pm ${fmt(metallic)}`);
    mtl.push(`Pr ${fmt(roughness)}`);
    mtl.push('d 1', 'illum 2', '');
  });

  return { obj: `${lines.join('\n')}\n`, mtl: `${mtl.join('\n')}\n`, vertexCount: vertexCursor - 1 };
}
