// Orthographic visual-hull reconstruction from aligned binary silhouettes.
// This is a conservative voxel hull, not photogrammetry: concavities and hidden detail
// that no silhouette constrains cannot be recovered. Masks must be aligned/canonical.
const finite = Number.isFinite;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const VIEW_PLANE = Object.freeze({
  front: 'xy', back: 'xy', left: 'zy', right: 'zy', top: 'xz', bottom: 'xz'
});


/**
 * Crops empty image margins and recentres a silhouette without stretching it.
 * Front/side views are height-normalized so the object's vertical scale matches.
 * Returns a square mask and source crop metadata for repeatable registration.
 */
export function normalizeSilhouetteMask(mask, width, height, {
  threshold = 128, outputSize = 256, targetFraction = 0.82,
  anchorX = 0.5, anchorY = 0.5
} = {}) {
  if (!(mask instanceof Uint8Array || mask instanceof Uint8ClampedArray) ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || mask.length !== width * height) {
    throw new TypeError('Некорректная маска для нормализации.');
  }
  if (!Number.isInteger(outputSize) || outputSize < 8 ||
      !finite(targetFraction) || targetFraction <= 0 || targetFraction > 1 ||
      !finite(anchorX) || anchorX < 0 || anchorX > 1 ||
      !finite(anchorY) || anchorY < 0 || anchorY > 1) {
    throw new RangeError('Параметры нормализации силуэта заданы неверно.');
  }
  let minX=width,minY=height,maxX=0,maxY=0,area=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x]>=threshold){
    area++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+1);maxY=Math.max(maxY,y+1);
  }
  if(!area)throw new TypeError('Силуэт пуст — нечего нормализовать.');
  const boxW=maxX-minX,boxH=maxY-minY;
  const scale=Math.min(outputSize*targetFraction/boxH,outputSize*targetFraction/boxW);
  const drawW=Math.max(1,Math.round(boxW*scale)),drawH=Math.max(1,Math.round(boxH*scale));
  const left=Math.round((outputSize-drawW)*anchorX),top=Math.round((outputSize-drawH)*anchorY);
  const output=new Uint8Array(outputSize*outputSize);
  for(let oy=0;oy<drawH;oy++)for(let ox=0;ox<drawW;ox++){
    const sx=minX+Math.min(boxW-1,Math.floor(ox/scale));
    const sy=minY+Math.min(boxH-1,Math.floor(oy/scale));
    if(mask[sy*width+sx]>=threshold)output[(top+oy)*outputSize+left+ox]=255;
  }
  return {mask:output,width:outputSize,height:outputSize,bounds:{minX,minY,maxX,maxY},
    normalizedBounds:{minX:left,minY:top,maxX:left+drawW,maxY:top+drawH},
    sourceArea:area,scale,anchor:{x:anchorX,y:anchorY}};
}

/**
 * Applies a per-view registration transform to a normalized silhouette.
 * Offsets are fractions of the canvas size; scale is uniform to preserve shape.
 */
export function transformSilhouetteMask(mask, width, height, {
  threshold = 128, rotation = 0, flipX = false, flipY = false,
  scale = 1, offsetX = 0, offsetY = 0
} = {}) {
  if (!(mask instanceof Uint8Array || mask instanceof Uint8ClampedArray) ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || mask.length !== width * height) {
    throw new TypeError('Некорректная маска для выравнивания.');
  }
  if (![0,90,180,270].includes(rotation) || typeof flipX !== 'boolean' ||
      typeof flipY !== 'boolean' || !finite(scale) || scale < 0.5 || scale > 1.5 ||
      !finite(offsetX) || offsetX < -0.5 || offsetX > 0.5 ||
      !finite(offsetY) || offsetY < -0.5 || offsetY > 0.5) {
    throw new RangeError('Параметры выравнивания силуэта вне допустимого диапазона.');
  }
  const output = new Uint8Array(width * height);
  const c=Math.cos(-rotation*Math.PI/180),s=Math.sin(-rotation*Math.PI/180);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let u=((x+.5)/width-.5-offsetX)/scale;
    let v=((y+.5)/height-.5-offsetY)/scale;
    const rx=u*c-v*s, ry=u*s+v*c;
    u=flipX?-rx:rx;v=flipY?-ry:ry;
    const sx=Math.floor((u+.5)*width),sy=Math.floor((.5-v)*height);
    if(sx>=0&&sx<width&&sy>=0&&sy<height&&mask[sy*width+sx]>=threshold)
      output[y*width+x]=255;
  }
  return output;
}

/**
 * Paints a circular brush into a binary silhouette mask.
 * Returns a new mask; the input remains unchanged so callers can keep undo history.
 */
export function paintSilhouetteMask(mask, width, height, x, y, radius, foreground = false) {
  if (!(mask instanceof Uint8Array || mask instanceof Uint8ClampedArray) ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || mask.length !== width * height) {
    throw new TypeError('Некорректная маска для кисти.');
  }
  if (![x, y, radius].every(finite) || radius <= 0 ||
      typeof foreground !== 'boolean') {
    throw new RangeError('Неверные координаты или размер кисти.');
  }
  const output = new Uint8Array(mask);
  const minX = Math.max(0, Math.floor(x - radius));
  const maxX = Math.min(width - 1, Math.ceil(x + radius));
  const minY = Math.max(0, Math.floor(y - radius));
  const maxY = Math.min(height - 1, Math.ceil(y + radius));
  const r2 = radius * radius;
  for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
    if ((px - x) ** 2 + (py - y) ** 2 <= r2) output[py * width + px] = foreground ? 255 : 0;
  }
  return output;
}


/**
 * Paints a continuous circular-brush stroke between two mask-space points.
 * Spacing is at most half the brush radius, preventing gaps during fast pointer movement.
 */
export function paintSilhouetteStroke(mask, width, height, fromX, fromY, toX, toY, radius, foreground = false) {
  if (!(mask instanceof Uint8Array || mask instanceof Uint8ClampedArray) ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || mask.length !== width * height) {
    throw new TypeError('Некорректная маска для кисти.');
  }
  if (![fromX, fromY, toX, toY, radius].every(finite) || radius <= 0 ||
      typeof foreground !== 'boolean') {
    throw new RangeError('Неверные координаты или размер кисти.');
  }
  const output = new Uint8Array(mask);
  const dx = toX - fromX, dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(distance / Math.max(1, radius * 0.5)));
  const r2 = radius * radius;
  for (let step = 0; step <= steps; step++) {
    const t = step / steps, cx = fromX + dx * t, cy = fromY + dy * t;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) output[y * width + x] = foreground ? 255 : 0;
    }
  }
  return output;
}

export function buildVisualHullGeometry(views, {
  resolution = 32,
  dimensions = { x: 2, y: 2, z: 2 },
  maxVoxels = 262144,
  threshold = 128
} = {}) {
  if (!Array.isArray(views) || views.length < 2) {
    throw new TypeError('Нужно минимум два силуэтных ракурса.');
  }
  const normalized = views.map((view, index) => {
    const plane = VIEW_PLANE[view?.direction];
    if (!plane) throw new TypeError('Неизвестное направление ракурса: ' + view?.direction);
    if (!(view.mask instanceof Uint8Array || view.mask instanceof Uint8ClampedArray) ||
        !Number.isInteger(view.width) || !Number.isInteger(view.height) ||
        view.width < 1 || view.height < 1 || view.mask.length !== view.width * view.height) {
      throw new TypeError('Некорректная маска ракурса №' + (index + 1) + '.');
    }
    return { ...view, plane };
  });
  if (new Set(normalized.map(v => v.plane)).size < 2) {
    throw new TypeError('Нужны силуэты минимум в двух непараллельных плоскостях (спереди/сбоку/сверху).');
  }
  for (const axis of ['x', 'y', 'z']) {
    if (!finite(dimensions?.[axis]) || dimensions[axis] <= 0) {
      throw new RangeError('Размеры X/Y/Z должны быть положительными.');
    }
  }
  const requested = typeof resolution === 'number'
    ? { x: resolution, y: resolution, z: resolution }
    : resolution;
  const nx = Math.max(2, Math.floor(requested?.x || 32));
  const ny = Math.max(2, Math.floor(requested?.y || 32));
  const nz = Math.max(2, Math.floor(requested?.z || 32));
  const cap = Math.max(8, Math.floor(maxVoxels));
  const factor = Math.min(1, Math.cbrt(cap / (nx * ny * nz)));
  const sx = Math.max(2, Math.floor(nx * factor));
  const sy = Math.max(2, Math.floor(ny * factor));
  const sz = Math.max(2, Math.floor(nz * factor));
  if (sx * sy * sz > cap) throw new RangeError('Лимит объёма превышен выбранным разрешением.');
  const solid = new Uint8Array(sx * sy * sz);
  const at = (x, y, z) => (y * sz + z) * sx + x;
  const sample = (view, u, v) => {
    const px = clamp(Math.floor(u * view.width), 0, view.width - 1);
    const py = clamp(Math.floor((1 - v) * view.height), 0, view.height - 1);
    return view.mask[py * view.width + px] >= threshold;
  };
  let occupied = 0;
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const uX = (x + .5) / sx, vY = (y + .5) / sy, vZ = (z + .5) / sz;
    let inside = true;
    for (const view of normalized) {
      let u, v;
      if (view.plane === 'xy') { u = uX; v = vY; }
      else if (view.plane === 'zy') { u = vZ; v = vY; }
      else { u = uX; v = vZ; }
      if (!sample(view, u, v)) { inside = false; break; }
    }
    if (inside) { solid[at(x, y, z)] = 1; occupied++; }
  }
  if (!occupied) throw new TypeError('Силуэты не имеют общего объёма. Проверьте выравнивание и ориентацию ракурсов.');
  const positions = [], indices = [];
  const hx = dimensions.x / 2, hy = dimensions.y / 2, hz = dimensions.z / 2;
  const point = (x, y, z) => [
    -hx + x / sx * dimensions.x,
    -hy + y / sy * dimensions.y,
    -hz + z / sz * dimensions.z
  ];
  const faces = [
    { d: [0,-1,0], c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
    { d: [0,1,0], c: [[0,1,0],[0,1,1],[1,1,1],[1,1,0]] },
    { d: [-1,0,0], c: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
    { d: [1,0,0], c: [[1,0,0],[1,1,0],[1,1,1],[1,0,1]] },
    { d: [0,0,-1], c: [[0,0,0],[0,1,0],[1,1,0],[1,0,0]] },
    { d: [0,0,1], c: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]] }
  ];
  const isSolid = (x,y,z) => x>=0 && y>=0 && z>=0 && x<sx && y<sy && z<sz && solid[at(x,y,z)] === 1;
  for (let y=0;y<sy;y++) for (let z=0;z<sz;z++) for (let x=0;x<sx;x++) {
    if (!isSolid(x,y,z)) continue;
    for (const face of faces) {
      if (isSolid(x+face.d[0],y+face.d[1],z+face.d[2])) continue;
      const base = positions.length / 3;
      for (const c of face.c) positions.push(...point(x+c[0],y+c[1],z+c[2]));
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  return {
    positions, indices, voxelCount: occupied,
    vertexCount: positions.length / 3, triangleCount: indices.length / 3,
    resolution: { x: sx, y: sy, z: sz },
    dimensions: { ...dimensions },
    viewDirections: normalized.map(v => v.direction),
    reconstruction: 'orthographic-visual-hull',
    limitations: ['silhouettes-must-be-aligned', 'concavities-not-visible-in-silhouettes-are-not-reconstructed', 'not-photogrammetry']
  };
}

export function createVisualHullMesh(BABYLON, scene, options) {
  const geometry = buildVisualHullGeometry(options.views, options);
  const mesh = new BABYLON.Mesh(options.name || 'WorldForge visual hull', scene);
  const data = new BABYLON.VertexData();
  data.positions = geometry.positions;
  data.indices = geometry.indices;
  data.normals = [];
  BABYLON.VertexData.ComputeNormals(data.positions, data.indices, data.normals);
  data.applyToMesh(mesh, true);
  mesh.metadata = { worldForge: {
    kind: 'orthographic-visual-hull',
    voxelCount: geometry.voxelCount,
    resolution: geometry.resolution,
    viewDirections: geometry.viewDirections,
    limitations: geometry.limitations
  }};
  return { mesh, geometry };
}
