const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64FromBytes(bytes) {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const packed = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64[(packed >> 18) & 63];
    output += BASE64[(packed >> 12) & 63];
    output += i + 1 < bytes.length ? BASE64[(packed >> 6) & 63] : '=';
    output += i + 2 < bytes.length ? BASE64[packed & 63] : '=';
  }
  return output;
}

function pad4(bytes) {
  while (bytes.length % 4 !== 0) bytes.push(0);
}

function pushFloat32(bytes, values) {
  pad4(bytes);
  const offset = bytes.length;
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, index) => view.setFloat32(index * 4, value, true));
  for (const byte of new Uint8Array(view.buffer)) bytes.push(byte);
  return { offset, length: values.length * 4 };
}

function pushUint32(bytes, values) {
  pad4(bytes);
  const offset = bytes.length;
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, index) => view.setUint32(index * 4, value, true));
  for (const byte of new Uint8Array(view.buffer)) bytes.push(byte);
  return { offset, length: values.length * 4 };
}

function bounds(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[i + axis];
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  }
  return { min, max };
}

/**
 * Builds an embedded-buffer glTF 2.0 document from a baked model snapshot.
 * All node transforms are identity because vertices are already in world space.
 */
export function buildGltf(objects, options = {}) {
  const generator = options.generator ?? 'Haru Studio v0.1';
  const binary = [];
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];
  const materials = [];
  const usedNames = new Set();

  objects.forEach((object, objectIndex) => {
    if (!object.positions?.length || !object.indices?.length) return;
    const nameBase = String(object.name || `Object_${objectIndex + 1}`).trim() || `Object_${objectIndex + 1}`;
    let name = nameBase;
    let suffix = 2;
    while (usedNames.has(name)) {
      name = `${nameBase}_${suffix}`;
      suffix += 1;
    }
    usedNames.add(name);

    const positionData = pushFloat32(binary, object.positions);
    const positionView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: positionData.offset, byteLength: positionData.length, target: 34962 });
    const box = bounds(object.positions);
    const positionAccessor = accessors.length;
    accessors.push({
      bufferView: positionView,
      componentType: 5126,
      count: object.positions.length / 3,
      type: 'VEC3',
      min: box.min,
      max: box.max,
    });

    let normalAccessor = null;
    if (object.normals?.length === object.positions.length) {
      const normalized = new Float32Array(object.normals.length);
      for (let i = 0; i < object.normals.length; i += 3) {
        const length = Math.hypot(object.normals[i], object.normals[i + 1], object.normals[i + 2]);
        if (length > 1e-12 && Number.isFinite(length)) {
          normalized[i] = object.normals[i] / length;
          normalized[i + 1] = object.normals[i + 1] / length;
          normalized[i + 2] = object.normals[i + 2] / length;
        } else {
          // Some generated primitives include unused or degenerate vertices with zero normals.
          normalized[i + 1] = 1;
        }
      }
      const normalData = pushFloat32(binary, normalized);
      const normalView = bufferViews.length;
      bufferViews.push({ buffer: 0, byteOffset: normalData.offset, byteLength: normalData.length, target: 34962 });
      normalAccessor = accessors.length;
      accessors.push({
        bufferView: normalView,
        componentType: 5126,
        count: object.normals.length / 3,
        type: 'VEC3',
      });
    }

    const indexData = pushUint32(binary, object.indices);
    const indexView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: indexData.offset, byteLength: indexData.length, target: 34963 });
    const indexAccessor = accessors.length;
    accessors.push({
      bufferView: indexView,
      componentType: 5125,
      count: object.indices.length,
      type: 'SCALAR',
    });

    const color = object.color ?? [0.75, 0.75, 0.78];
    const materialIndex = materials.length;
    materials.push({
      name: `mat_${name}`,
      pbrMetallicRoughness: {
        baseColorFactor: [color[0], color[1], color[2], 1],
        metallicFactor: object.metallic ?? 0,
        roughnessFactor: object.roughness ?? 0.55,
      },
      doubleSided: false,
    });

    const attributes = { POSITION: positionAccessor };
    if (normalAccessor !== null) attributes.NORMAL = normalAccessor;
    const meshIndex = meshes.length;
    meshes.push({
      name,
      primitives: [{ attributes, indices: indexAccessor, material: materialIndex, mode: 4 }],
    });
    nodes.push({ name, mesh: meshIndex });
  });

  pad4(binary);
  const document = {
    asset: { version: '2.0', generator },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, index) => index) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: binary.length,
        uri: `data:application/octet-stream;base64,${base64FromBytes(new Uint8Array(binary))}`,
      },
    ],
  };
  return JSON.stringify(document, null, 2);
}

/** Package the same embedded geometry into a binary glTF 2.0 (GLB) container. */
export function buildGlb(objects, options = {}) {
  const document = JSON.parse(buildGltf(objects, options));
  const uri = document.buffers[0].uri;
  const prefix = 'data:application/octet-stream;base64,';
  if (!uri.startsWith(prefix)) throw new Error('Unexpected glTF buffer');
  const decoded = atob(uri.slice(prefix.length));
  const binary = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  delete document.buffers[0].uri;
  const json = new TextEncoder().encode(JSON.stringify(document));
  const jsonLength = (json.length + 3) & ~3;
  const binaryLength = (binary.length + 3) & ~3;
  const result = new Uint8Array(12 + 8 + jsonLength + 8 + binaryLength);
  const view = new DataView(result.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, result.length, true);
  view.setUint32(12, jsonLength, true); view.setUint32(16, 0x4e4f534a, true);
  result.fill(0x20, 20, 20 + jsonLength); result.set(json, 20);
  const binOffset = 20 + jsonLength;
  view.setUint32(binOffset, binaryLength, true); view.setUint32(binOffset + 4, 0x004e4942, true);
  result.set(binary, binOffset + 8);
  return result;
}
