import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeightfieldGeometry, createWorldForgeDocument, makeScatterPlacements, sampleHeightfieldHeight,
  seededRandom, validateAssetRecord, validateWorldForgeDocument, scatterInstancedAsset
} from './worldforge-pipeline.mjs';

test('heightfield creates a complete indexed terrain grid with normals-ready geometry', () => {
  const result = buildHeightfieldGeometry({ width: 100, depth: 80, segmentsX: 2, segmentsZ: 2, heights: [0,.2,0,.3,1,.3,0,.2,0], minHeight: -2, maxHeight: 18 });
  assert.equal(result.vertexCount, 9);
  assert.equal(result.triangleCount, 8);
  assert.equal(result.positions.length, 27);
  assert.equal(result.uvs.length, 18);
  assert.equal(result.positions[13], 18);
  assert.equal(Math.min(...result.positions.filter((_,i)=>i%3===1)), -2);
});

test('heightfield rejects malformed samples and dimensions', () => {
  assert.throws(() => buildHeightfieldGeometry({ width: 0, depth: 10, segmentsX: 1, segmentsZ: 1, heights: [0,0,0,0] }), /Invalid heightfield/);
  assert.throws(() => buildHeightfieldGeometry({ width: 10, depth: 10, segmentsX: 1, segmentsZ: 1, heights: [0] }), /sample count/);
});

test('seeded scatter is deterministic and bounded', () => {
  const options = { count: 64, bounds: { minX: -20, maxX: 30, minZ: 10, maxZ: 90 }, seed: 77 };
  const a = makeScatterPlacements(options), b = makeScatterPlacements(options);
  assert.deepEqual(a, b);
  assert.equal(a.length, 64);
  assert.ok(a.every(p => p.x >= -20 && p.x <= 30 && p.z >= 10 && p.z <= 90));
  assert.equal(seededRandom(4)(), seededRandom(4)());
});

test('asset provenance is mandatory', () => {
  assert.throws(() => validateAssetRecord({ id: 'tree' }), /requires name/);
  const asset = validateAssetRecord({ id: 'tree-01', name: 'Oak', url: 'https://assets.example/oak.glb', author: 'Studio', license: 'CC-BY-4.0' });
  assert.equal(asset.category, 'environment');
});

test('scene document round trips through schema validation', () => {
  const asset = { id: 'oak', name: 'Oak', url: 'https://assets.example/oak.glb', author: 'Studio', license: 'CC-BY-4.0' };
  const doc = createWorldForgeDocument({ name: 'Forest test', assets: [asset], placements: [{ x: 1, y: 0, z: 2 }] });
  assert.equal(validateWorldForgeDocument(doc), doc);
  assert.throws(() => validateWorldForgeDocument({ ...doc, version: 9 }), /Unsupported/);
});

test('height sampling bilinearly follows the authored heightmap and clamps at its edges', () => {
  const cfg = { width: 10, depth: 10, segmentsX: 1, segmentsZ: 1, heights: [0, 1, 1, 0], minHeight: 0, maxHeight: 20 };
  assert.equal(sampleHeightfieldHeight({ x: -5, z: -5, ...cfg }), 0);
  assert.equal(sampleHeightfieldHeight({ x: 5, z: -5, ...cfg }), 20);
  assert.equal(sampleHeightfieldHeight({ x: -5, z: 5, ...cfg }), 20);
  assert.equal(sampleHeightfieldHeight({ x: 5, z: 5, ...cfg }), 0);
  assert.equal(sampleHeightfieldHeight({ x: 0, z: 0, ...cfg }), 10);
});


test('instanced authored assets detach from source placement root and preserve local mesh transforms',()=>{
 const sourceRoot={position:{x:100,y:0,z:200}},instances=[];
 const source={parent:sourceRoot,position:{x:1,y:2,z:3},rotation:{x:.1,y:.2,z:.3},scaling:{x:2,y:3,z:4},isVisible:true,isPickable:true,alwaysSelectAsActiveMesh:true,createInstance(name){
  const instance={name,parent:sourceRoot,position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{set(x,y,z){Object.assign(this,{x,y,z})}},scaling:{set(x,y,z){Object.assign(this,{x,y,z})}}};instances.push(instance);return instance;
 }};
 const result=scatterInstancedAsset(source,[{x:10,y:0,z:20,rotationY:1,scale:.5}]);
 assert.equal(result.length,1);
 assert.equal(result[0].parent,null);
 assert.equal(result[0].isVisible,true);
 assert.deepEqual([result[0].position.x,result[0].position.y,result[0].position.z],[11,2,23]);
 assert.ok(Math.abs(result[0].rotation.y-1.2)<1e-9);
 assert.deepEqual([result[0].scaling.x,result[0].scaling.y,result[0].scaling.z],[1,1.5,2]);
 assert.equal(source.parent,sourceRoot);
});
