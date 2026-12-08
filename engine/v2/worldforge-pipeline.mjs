// WorldForge authoring pipeline for Babylon.js.
// Imports authored assets, builds heightfield terrain, layers PBR materials,
// scatters instanced assets, configures LOD and records measurable scene data.
// It deliberately does not fabricate final-quality props from primitive boxes.
export const WORLDFORGE_FORMAT = 'solo-worldforge-scene';
export const WORLDFORGE_VERSION = 1;

const finite = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function validateAssetRecord(record) {
  if (!record || typeof record !== 'object') throw new TypeError('Asset record must be an object.');
  for (const key of ['id', 'name', 'url', 'license', 'author']) {
    if (typeof record[key] !== 'string' || !record[key].trim()) throw new TypeError('Asset record requires ' + key + '.');
  }
  if (!/^https?:\/\//i.test(record.url) && !/^blob:/i.test(record.url) && !/^local:\/\//i.test(record.url)) {
    throw new TypeError('Asset URL must be HTTP(S) or a local blob URL.');
  }
  return Object.freeze({
    id: record.id.trim(), name: record.name.trim(), url: record.url,
    license: record.license.trim(), author: record.author.trim(),
    category: String(record.category || 'environment'),
    source: String(record.source || record.url),
    lod: record.lod || null,
    importedAt: record.importedAt || new Date().toISOString()
  });
}

export function seededRandom(seed = 1) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function buildHeightfieldGeometry({ width, depth, segmentsX, segmentsZ, heights, minHeight = 0, maxHeight = 24 }) {
  if (![width, depth, segmentsX, segmentsZ, minHeight, maxHeight].every(finite) ||
      width <= 0 || depth <= 0 || segmentsX < 1 || segmentsZ < 1 || maxHeight < minHeight) {
    throw new RangeError('Invalid heightfield dimensions or height range.');
  }
  const columns = Math.floor(segmentsX) + 1, rows = Math.floor(segmentsZ) + 1;
  if (!heights || heights.length !== columns * rows) throw new RangeError('Heightfield sample count does not match its grid.');
  const positions = [], uvs = [], indices = [];
  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < columns; x++) {
      const h = Number(heights[z * columns + x]);
      if (!finite(h)) throw new TypeError('Heightfield samples must be finite numbers.');
      positions.push((x / segmentsX - .5) * width, minHeight + clamp(h, 0, 1) * (maxHeight - minHeight), (z / segmentsZ - .5) * depth);
      uvs.push(x / segmentsX, z / segmentsZ);
      if (x < segmentsX && z < segmentsZ) {
        const a = z * columns + x, b = a + 1, c = a + columns, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  return { positions, uvs, indices, vertexCount: columns * rows, triangleCount: indices.length / 3 };
}

export function sampleHeightfieldHeight({ x, z, width, depth, segmentsX, segmentsZ, heights, minHeight = 0, maxHeight = 24 }) {
  if (![x, z, width, depth, segmentsX, segmentsZ, minHeight, maxHeight].every(finite) ||
      width <= 0 || depth <= 0 || segmentsX < 1 || segmentsZ < 1 ||
      !heights || heights.length !== (segmentsX + 1) * (segmentsZ + 1)) {
    throw new RangeError('Invalid heightfield sampling input.');
  }
  const gx = clamp((x / width + .5) * segmentsX, 0, segmentsX);
  const gz = clamp((z / depth + .5) * segmentsZ, 0, segmentsZ);
  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const x1 = Math.min(segmentsX, x0 + 1), z1 = Math.min(segmentsZ, z0 + 1);
  const tx = gx - x0, tz = gz - z0, stride = segmentsX + 1;
  const h00 = heights[z0 * stride + x0], h10 = heights[z0 * stride + x1];
  const h01 = heights[z1 * stride + x0], h11 = heights[z1 * stride + x1];
  const top = h00 + (h10 - h00) * tx, bottom = h01 + (h11 - h01) * tx;
  return minHeight + clamp(top + (bottom - top) * tz, 0, 1) * (maxHeight - minHeight);
}

export function createHeightfieldTerrain(BABYLON, scene, options) {
  const data = buildHeightfieldGeometry(options);
  const mesh = new BABYLON.Mesh(options.name || 'WorldForge terrain', scene);
  const vertexData = new BABYLON.VertexData();
  vertexData.positions = data.positions;
  vertexData.indices = data.indices;
  vertexData.uvs = data.uvs;
  vertexData.normals = [];
  BABYLON.VertexData.ComputeNormals(data.positions, data.indices, vertexData.normals);
  vertexData.applyToMesh(mesh, true);
  mesh.isPickable = true;
  mesh.receiveShadows = true;
  mesh.metadata = { ...(mesh.metadata || {}), worldForge: { kind: 'heightfield', segmentsX: options.segmentsX, segmentsZ: options.segmentsZ } };
  return { mesh, geometry: data };
}

export function createPBRMaterial(BABYLON, scene, {
  name = 'WorldForge PBR material', albedo = [0.42, 0.42, 0.38], metallic = 0,
  roughness = .85, albedoTexture = null, normalTexture = null,
  ambientTexture = null, metallicTexture = null, tiling = [8, 8]
} = {}) {
  const material = new BABYLON.PBRMaterial(name, scene);
  material.albedoColor = new BABYLON.Color3(...albedo.map(v => clamp(Number(v), 0, 1)));
  material.metallic = clamp(Number(metallic), 0, 1);
  material.roughness = clamp(Number(roughness), .02, 1);
  const addTexture = (url, slot, gammaSpace) => {
    if (!url) return;
    const texture = new BABYLON.Texture(url, scene, true, false);
    texture.uScale = tiling[0]; texture.vScale = tiling[1];
    if (gammaSpace !== undefined) texture.gammaSpace = gammaSpace;
    material[slot] = texture;
  };
  addTexture(albedoTexture, 'albedoTexture', true);
  addTexture(normalTexture, ' bumpTexture'.trim(), false);
  addTexture(ambientTexture, 'ambientTexture', false);
  addTexture(metallicTexture, 'metallicTexture', false);
  return material;
}

export async function importAuthoredAsset(BABYLON, scene, record, { rootUrl = '', fileName = null } = {}) {
  const asset = validateAssetRecord(record);
  if (!BABYLON.SceneLoader?.ImportMeshAsync) throw new Error('Babylon glTF loader is unavailable.');
  const url = fileName || asset.url;
  const result = await BABYLON.SceneLoader.ImportMeshAsync(null, rootUrl, url, scene);
  const meshes = (result.meshes || []).filter(mesh => mesh && mesh.getTotalVertices?.() > 0);
  if (!meshes.length) throw new Error('Imported asset contains no renderable meshes: ' + asset.name);
  for (const mesh of meshes) {
    mesh.isPickable = true;
    mesh.alwaysSelectAsActiveMesh = false;
    mesh.metadata = { ...(mesh.metadata || {}), worldForgeAsset: asset };
  }
  return { asset, meshes, skeletons: result.skeletons || [], animationGroups: result.animationGroups || [] };
}

export function scatterInstancedAsset(sourceMesh, placements, { name = 'WorldForge scatter', lodMesh = null, lodDistance = 45 } = {}) {
  if (!sourceMesh?.createInstance) throw new TypeError('Scatter source must be an instancable Babylon mesh.');
  if (!Array.isArray(placements)) throw new TypeError('Placements must be an array.');
  const instances = [];
  sourceMesh.isVisible = false;
  sourceMesh.isPickable = false;
  sourceMesh.alwaysSelectAsActiveMesh = false;
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    if (![p.x, p.y, p.z].every(finite)) throw new TypeError('Placement ' + i + ' has invalid coordinates.');
    const instance = sourceMesh.createInstance(name + ' #' + i);
    const localPosition=sourceMesh.position||{x:0,y:0,z:0},localRotation=sourceMesh.rotation||{x:0,y:0,z:0},localScale=sourceMesh.scaling||{x:1,y:1,z:1};
    instance.parent=null;
    instance.isVisible=true;
    instance.position.set(p.x+localPosition.x,p.y+localPosition.y,p.z+localPosition.z);
    if(sourceMesh.rotationQuaternion){
      const q=sourceMesh.rotationQuaternion,yaw=Number(p.rotationY)||0,s=Math.sin(yaw/2),c=Math.cos(yaw/2),Yaw=q.constructor;
      const yawQ=new Yaw(0,s,0,c);
      instance.rotationQuaternion=yawQ.multiply(q);
    }else instance.rotation.set(localRotation.x,localRotation.y+(Number(p.rotationY)||0),localRotation.z);
    const scale=p.scale??1;
    if(Array.isArray(scale))instance.scaling.set(localScale.x*scale[0],localScale.y*scale[1],localScale.z*scale[2]);
    else instance.scaling.set(localScale.x*scale,localScale.y*scale,localScale.z*scale);
    instance.isPickable = false;
    instance.alwaysSelectAsActiveMesh = false;
    if (lodMesh && instance.addLODLevel) instance.addLODLevel(lodDistance, lodMesh);
    instances.push(instance);
  }
  return instances;
}

export function makeScatterPlacements({ count, bounds, seed = 1, minScale = .85, maxScale = 1.15, y = 0, slope = null }) {
  if (!Number.isInteger(count) || count < 0 || !bounds || ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(finite) ||
      bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ) throw new RangeError('Invalid scatter count or bounds.');
  const random = seededRandom(seed), placements = [];
  for (let i = 0; i < count; i++) {
    const x = bounds.minX + random() * (bounds.maxX - bounds.minX);
    const z = bounds.minZ + random() * (bounds.maxZ - bounds.minZ);
    const groundY = typeof slope === 'function' ? slope(x, z) : y;
    placements.push({ x, y: finite(groundY) ? groundY : y, z, rotationY: random() * Math.PI * 2, scale: minScale + random() * (maxScale - minScale) });
  }
  return placements;
}

export function applySceneOptimization(scene, { camera = scene.activeCamera, maxZ = 650 } = {}) {
  if (camera) camera.maxZ = Math.max(camera.maxZ || 0, maxZ);
  let enabled = 0, vertices = 0, instances = 0;
  for (const mesh of scene.meshes || []) {
    if (!mesh || mesh.isDisposed?.()) continue;
    mesh.alwaysSelectAsActiveMesh = false;
    mesh.isPickable = mesh.metadata?.worldForgeAsset ? mesh.isPickable : false;
    if (mesh.isEnabled?.() && mesh.isVisible) {
      enabled++;
      vertices += mesh.getTotalVertices?.() || 0;
      if (mesh.isAnInstance) instances++;
    }
  }
  return { enabledMeshes: enabled, vertices, instances, drawCallsEstimate: enabled, maxCameraDistance: camera?.maxZ ?? null };
}

export function createWorldForgeDocument({ name, assets = [], terrain = null, placements = [], notes = '' }) {
  if (!name || typeof name !== 'string') throw new TypeError('Scene name is required.');
  return {
    format: WORLDFORGE_FORMAT, version: WORLDFORGE_VERSION, name,
    createdAt: new Date().toISOString(), notes,
    assets: assets.map(a => ({ id: a.id, name: a.name, url: a.url, source: a.source, author: a.author, license: a.license, category: a.category })),
    terrain, placements
  };
}

export function validateWorldForgeDocument(document) {
  if (!document || document.format !== WORLDFORGE_FORMAT || document.version !== WORLDFORGE_VERSION ||
      typeof document.name !== 'string' || !Array.isArray(document.assets) || !Array.isArray(document.placements)) {
    throw new TypeError('Unsupported or malformed WorldForge document.');
  }
  document.assets.forEach(validateAssetRecord);
  for (const p of document.placements) if (![p.x, p.y, p.z].every(finite)) throw new TypeError('Invalid scene placement.');
  return document;
}
