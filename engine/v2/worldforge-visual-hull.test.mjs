import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVisualHullGeometry } from './worldforge-visual-hull.mjs';

function mask(width, height, predicate) {
  const data = new Uint8Array(width * height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) if (predicate(x,y)) data[y*width+x]=255;
  return data;
}
const full = mask(8,8,()=>true);

test('visual hull intersects two non-parallel full silhouettes into a closed volume', () => {
  const g = buildVisualHullGeometry([
    {direction:'front',mask:full,width:8,height:8},
    {direction:'left',mask:full,width:8,height:8}
  ], {resolution:8,dimensions:{x:2,y:2,z:2}});
  assert.equal(g.voxelCount,512);
  assert.equal(g.triangleCount,12*8*8);
  assert.equal(g.reconstruction,'orthographic-visual-hull');
  assert.deepEqual(g.viewDirections,['front','left']);
});

test('visual hull preserves silhouette constraints from a narrow side view', () => {
  const narrow = mask(8,8,(x)=>x>=3&&x<=4);
  const g = buildVisualHullGeometry([
    {direction:'front',mask:full,width:8,height:8},
    {direction:'left',mask:narrow,width:8,height:8}
  ], {resolution:8});
  assert.equal(g.voxelCount,128);
  assert.ok(g.voxelCount < 8*8*8);
});

test('visual hull accepts three projection planes and rejects parallel-only views', () => {
  const g = buildVisualHullGeometry([
    {direction:'front',mask:full,width:8,height:8},
    {direction:'right',mask:full,width:8,height:8},
    {direction:'top',mask:full,width:8,height:8}
  ], {resolution:4});
  assert.equal(g.voxelCount,64);
  assert.throws(()=>buildVisualHullGeometry([
    {direction:'front',mask:full,width:8,height:8},
    {direction:'back',mask:full,width:8,height:8}
  ]),/непараллельных/);
});

test('visual hull rejects empty intersections and malformed silhouettes', () => {
  const empty = new Uint8Array(64);
  assert.throws(()=>buildVisualHullGeometry([
    {direction:'front',mask:empty,width:8,height:8},
    {direction:'left',mask:full,width:8,height:8}
  ]),/общего объёма/);
  assert.throws(()=>buildVisualHullGeometry([
    {direction:'front',mask:new Uint8Array(3),width:8,height:8},
    {direction:'left',mask:full,width:8,height:8}
  ]),/Некорректная маска/);
  assert.throws(()=>buildVisualHullGeometry([{direction:'front',mask:full,width:8,height:8}]),/минимум два/);
});

test('visual hull caps requested voxel resolution to the memory budget', () => {
  const g = buildVisualHullGeometry([
    {direction:'front',mask:full,width:8,height:8},
    {direction:'top',mask:full,width:8,height:8}
  ], {resolution:64,maxVoxels:4096});
  assert.ok(g.voxelCount <= 4096);
  assert.ok(g.resolution.x*g.resolution.y*g.resolution.z <= 4096);
});

import { normalizeSilhouetteMask } from './worldforge-visual-hull.mjs';

test('silhouette normalization removes margins, centres the subject and preserves aspect ratio', () => {
  const source=mask(20,30,(x,y)=>x>=5&&x<15&&y>=5&&y<25);
  const result=normalizeSilhouetteMask(source,20,30,{outputSize:100,targetFraction:.8});
  assert.deepEqual(result.bounds,{minX:5,minY:5,maxX:15,maxY:25});
  assert.deepEqual(result.normalizedBounds,{minX:30,minY:10,maxX:70,maxY:90});
  assert.equal(result.width,100);
  assert.equal(result.height,100);
  assert.equal(result.sourceArea,200);
});

test('silhouette normalization rejects empty and malformed masks', () => {
  assert.throws(()=>normalizeSilhouetteMask(new Uint8Array(20),5,5),/Некорректная маска/);
  assert.throws(()=>normalizeSilhouetteMask(new Uint8Array(25),5,5),/Силуэт пуст/);
});

test('silhouette normalization supports adjustable anchoring without distortion', () => {
  const source=mask(10,10,(x,y)=>x>=2&&x<8&&y>=1&&y<9);
  const result=normalizeSilhouetteMask(source,10,10,{outputSize:100,targetFraction:.8,anchorX:.25,anchorY:.75});
  assert.equal(result.normalizedBounds.minX,10);
  assert.equal(result.normalizedBounds.minY,15);
  assert.equal(result.normalizedBounds.maxY-result.normalizedBounds.minY,80);
});

import { transformSilhouetteMask } from './worldforge-visual-hull.mjs';

test('silhouette registration preserves a centred shape under quarter-turn rotation', () => {
  const source=mask(9,9,(x,y)=>x>=3&&x<=5&&y>=2&&y<=6);
  const rotated=transformSilhouetteMask(source,9,9,{rotation:90});
  assert.equal(rotated.reduce((n,v)=>n+(v>=128),0),15);
  assert.deepEqual(
    [rotated.findIndex(v=>v>=128)%9, Math.floor(rotated.findIndex(v=>v>=128)/9)],
    [2,3]
  );
});

test('silhouette registration supports flips, uniform scale and offsets', () => {
  const source=mask(20,20,(x,y)=>x>=7&&x<=12&&y>=7&&y<=12);
  const flipped=transformSilhouetteMask(source,20,20,{flipX:true});
  assert.deepEqual(
    [flipped.findIndex(v=>v>=128)%20, Math.floor(flipped.findIndex(v=>v>=128)/20)],
    [7,7]
  );
  const shifted=transformSilhouetteMask(source,20,20,{offsetX:.1,offsetY:-.1});
  const first=shifted.findIndex(v=>v>=128);
  assert.deepEqual([first%20,Math.floor(first/20)],[9,5]);
  const enlarged=transformSilhouetteMask(source,20,20,{scale:1.2});
  assert.ok(enlarged.reduce((n,v)=>n+(v>=128),0)>source.reduce((n,v)=>n+(v>=128),0));
});

test('silhouette registration rejects unsafe transform values', () => {
  assert.throws(()=>transformSilhouetteMask(full,8,8,{rotation:45}),/Параметры выравнивания/);
  assert.throws(()=>transformSilhouetteMask(full,8,8,{scale:2}),/Параметры выравнивания/);
});

import { paintSilhouetteMask } from './worldforge-visual-hull.mjs';

test('silhouette brush restores and erases pixels without mutating the source mask', () => {
  const source = new Uint8Array(25);
  const restored = paintSilhouetteMask(source, 5, 5, 2, 2, 1.1, true);
  assert.equal(restored.reduce((n, value) => n + (value >= 128), 0), 5);
  assert.equal(source.reduce((n, value) => n + value, 0), 0);
  const erased = paintSilhouetteMask(restored, 5, 5, 2, 2, 1.1, false);
  assert.equal(erased.reduce((n, value) => n + (value >= 128), 0), 0);
});

test('silhouette brush clips at image edges and rejects invalid input', () => {
  const painted = paintSilhouetteMask(new Uint8Array(16), 4, 4, 0, 0, 1.5, true);
  assert.equal(painted.reduce((n, value) => n + (value >= 128), 0), 4);
  assert.throws(() => paintSilhouetteMask(new Uint8Array(3), 4, 4, 1, 1, 2), /Некорректная маска/);
  assert.throws(() => paintSilhouetteMask(new Uint8Array(16), 4, 4, 1, 1, 0), /Неверные координаты/);
});

import { paintSilhouetteStroke } from './worldforge-visual-hull.mjs';

test('silhouette brush interpolates fast pointer movement into a continuous stroke', () => {
  const source = new Uint8Array(20 * 5);
  const stroke = paintSilhouetteStroke(source, 20, 5, 1, 2, 18, 2, 1.2, true);
  for (let x = 1; x <= 18; x++) assert.equal(stroke[2 * 20 + x], 255, 'stroke gap at x=' + x);
  assert.equal(source.reduce((sum, value) => sum + value, 0), 0);
  const erased = paintSilhouetteStroke(stroke, 20, 5, 1, 2, 18, 2, 1.2, false);
  for (let x = 1; x <= 18; x++) assert.equal(erased[2 * 20 + x], 0);
});
