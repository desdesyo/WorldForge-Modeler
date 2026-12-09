import test from "node:test";
import assert from "node:assert/strict";
import {buildSeparateConnectedComponentsGeometry,buildSplitSelectedFacesGeometry,buildJoinMeshGeometries} from "./worldforge-mfg-components.mjs";
const tetra=(offset=0)=>({positions:[0,0,0,1,0,0,0,1,0,0,0,1].map((v,i)=>v+(i%3===0?offset:0)),indices:[0,2,1,0,1,3,0,3,2,1,2,3]});
test("Separate extracts deterministic disconnected components and preserves vertex attributes/material groups",()=>{
 const a=tetra(),b=tetra(3),positions=[...a.positions,...b.positions],indices=[...a.indices,...b.indices.map(i=>i+4)];
 const uvs=Array.from({length:8},(_,i)=>[i/8,i/8]).flat(),normals=Array.from({length:8},()=>[0,1,0]).flat(),faceMaterials=[0,0,1,1,2,2,3,3];
 const result=buildSeparateConnectedComponentsGeometry(positions,indices,{uvs,normals,faceMaterials});
 assert.equal(result.componentCount,2);assert.deepEqual(result.components.map(c=>c.triangleCount),[4,4]);
 assert.equal(result.components[0].uvs.length,8);assert.equal(result.components[1].normals.length,12);
 assert.deepEqual(result.components[0].materialGroups.map(g=>g.materialIndex),[0,1]);
 assert.deepEqual(buildSeparateConnectedComponentsGeometry(positions,indices).components.map(c=>c.indices),result.components.map(c=>c.indices));
});
test("Separate rejects budgets, invalid indices and non-finite coordinates",()=>{
 const a=tetra();assert.throws(()=>buildSeparateConnectedComponentsGeometry(a.positions,a.indices,{maxComponents:0}),/maxComponents/);
 assert.throws(()=>buildSeparateConnectedComponentsGeometry(a.positions,[...a.indices,99,1,2]),/out of range/);
 const bad=a.positions.slice();bad[0]=NaN;assert.throws(()=>buildSeparateConnectedComponentsGeometry(bad,a.indices),/finite/);
});
test("Split extracts explicit selected faces and leaves a valid remainder",()=>{
 const a=tetra(),result=buildSplitSelectedFacesGeometry(a.positions,a.indices,{faceIndices:[0,2]});
 assert.equal(result.selected.triangleCount,2);assert.equal(result.remaining.triangleCount,2);
 assert.throws(()=>buildSplitSelectedFacesGeometry(a.positions,a.indices,{faceIndices:[0,99]}),/out of range/);
 assert.throws(()=>buildSplitSelectedFacesGeometry(a.positions,a.indices,{faceIndices:[0,1,2,3]}),/leave at least one/);
});
test("Join combines indexed meshes with offsets and preserves common vertex buffers",()=>{
 const a=tetra(),b=tetra(2),joined=buildJoinMeshGeometries([
  {...a,uvs:Array(8).fill(.25),normals:Array(12).fill(1),faceMaterials:Array(4).fill(0)},
  {...b,uvs:Array(8).fill(.75),normals:Array(12).fill(0),faceMaterials:Array(4).fill(1)}
 ]);
 assert.equal(joined.sourceMeshCount,2);assert.equal(joined.vertexCount,8);assert.equal(joined.triangleCount,8);
 assert.equal(joined.uvs.length,16);assert.equal(joined.normals.length,24);
 assert.deepEqual(joined.materialGroups.map(g=>g.materialIndex),[0,1]);
 assert.throws(()=>buildJoinMeshGeometries([a]),/at least two/);
 assert.throws(()=>buildJoinMeshGeometries([a,b],{maxTriangles:7}),/budget/);
});
