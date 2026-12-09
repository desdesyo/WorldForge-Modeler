import test from "node:test";
import assert from "node:assert/strict";
import {buildBooleanGeometry,buildUniformRemeshGeometry,buildVoxelRemeshGeometry,buildSdfRemeshGeometry} from "./worldforge-csg-remesh.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";

function box(x0=0,x1=1,y0=0,y1=1,z0=0,z1=1){
 const p=[x0,y0,z0,x1,y0,z0,x1,y1,z0,x0,y1,z0,x0,y0,z1,x1,y0,z1,x1,y1,z1,x0,y1,z1];
 const ix=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 return {positions:p,indices:ix};
}
function signedVolume(g){let v=0;for(let i=0;i<g.indices.length;i+=3){const a=g.indices[i]*3,b=g.indices[i+1]*3,c=g.indices[i+2]*3;const ax=g.positions[a],ay=g.positions[a+1],az=g.positions[a+2],bx=g.positions[b],by=g.positions[b+1],bz=g.positions[b+2],cx=g.positions[c],cy=g.positions[c+1],cz=g.positions[c+2];v+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6;}return Math.abs(v);}
test("BSP Boolean union, subtraction and intersection produce expected closed solids",()=>{
 const a=box(),b=box(.5,1.5);
 for(const [operation,expected] of [["union",1.5],["subtract",.5],["intersect",.5]]){
  const out=buildBooleanGeometry(a,b,{operation});
  assert.ok(Math.abs(signedVolume(out)-expected)<1e-5,operation+" volume actual="+signedVolume(out)+" vertices="+out.vertexCount+" triangles="+out.triangleCount+" topology="+JSON.stringify(inspectMfgTopology(out)));
  assert.equal(inspectMfgTopology(out).isClosedManifold,true,operation+" closed manifold");
  assert.ok(out.triangleCount>0);
 }
});
test("Boolean rejects unknown operations, invalid indices and empty results",()=>{
 assert.throws(()=>buildBooleanGeometry(box(),box(),{operation:"xor"}),/union\|subtract\|intersect/);
 assert.throws(()=>buildBooleanGeometry({positions:[0,0,0],indices:[0,1,2]},box()),/Indexed triangle/);
 assert.throws(()=>buildBooleanGeometry(box(),box(2,3),{operation:"intersect"}),/empty mesh/);
});
test("uniform remesh refines long edges, preserves UVs and keeps shared topology",()=>{
 const source=box(),uvs=Array.from({length:source.positions.length/3},(_,i)=>[i%2,Math.floor(i/2)%2]).flat();
 const out=buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.6,iterations:3,uvs});
 assert.ok(out.triangleCount>source.indices.length/3);
 assert.equal(out.uvs.length,out.vertexCount*2);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("uniform remesh validates quality and triangle budgets",()=>{
 const source=box();
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:0}),/positive/);
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.1,iterations:7}),/1..6/);
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.1,iterations:6,maxTriangles:20}),/triangle budget/);
});

test("Voxel Remesh voxelizes a closed solid and extracts a closed blocky boundary",()=>{
 const source=box(),out=buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:.2,maxVoxels:10000});
 const topology=inspectMfgTopology(out),volume=signedVolume(out);
 assert.ok(out.occupiedVoxels>0);assert.ok(out.triangleCount>12);assert.equal(topology.isClosedManifold,true,JSON.stringify(topology));
 assert.ok(Math.abs(volume-1)<.25,"voxel volume="+volume);assert.equal(out.uvs,null);assert.equal(out.operation,"voxel-remesh");
});
test("Voxel Remesh is deterministic and refuses open, invalid and over-budget sources",()=>{
 const source=box(),a=buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:.25}),b=buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:.25});
 assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
 assert.throws(()=>buildVoxelRemeshGeometry([0,0,0,1,0,0,0,1,0],[0,1,2]),/closed two-manifold/i);
 assert.throws(()=>buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:0}),/positive/i);
 assert.throws(()=>buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:.001,maxVoxels:100}),/maxVoxels/i);
 assert.throws(()=>buildVoxelRemeshGeometry(source.positions,source.indices,{voxelSize:.1,maxRayTests:1}),/ray-test budget/i);
});

test("SDF Remesh samples a signed distance field and extracts a closed isosurface",()=>{
 const source=box(),out=buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:.2,maxSamples:5000,maxDistanceTests:100000,maxRayTests:100000,maxTriangles:50000});
 const topology=inspectMfgTopology(out),volume=signedVolume(out);
 assert.ok(out.samples>0&&out.distanceTests>0&&out.rayTests>0);
 assert.ok(out.triangleCount>12);assert.equal(topology.isClosedManifold,true,JSON.stringify(topology));
 assert.ok(Math.abs(volume-1)<.25,"SDF volume="+volume);
 assert.equal(out.uvs,null);assert.equal(out.operation,"sdf-remesh");
});
test("SDF Remesh is deterministic and enforces closed-source and work budgets",()=>{
 const source=box(),a=buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:.25}),b=buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:.25});
 assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
 assert.throws(()=>buildSdfRemeshGeometry([0,0,0,1,0,0,0,1,0],[0,1,2]),/closed two-manifold/i);
 assert.throws(()=>buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:0}),/positive/i);
 assert.throws(()=>buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:.001,maxSamples:100}),/maxSamples/i);
 assert.throws(()=>buildSdfRemeshGeometry(source.positions,source.indices,{cellSize:.1,maxDistanceTests:1}),/distance-test budget/i);
});
