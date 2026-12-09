import test from "node:test";
import assert from "node:assert/strict";
import {buildQuadricDecimateGeometry} from "./worldforge-mfg-decimate.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";
function box(){return {positions:[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};}
test("QEM Decimate reduces a closed solid and returns a manifold indexed mesh",()=>{
 const s=box(),uvs=Array.from({length:8},(_,i)=>[i%2,Math.floor(i/2)%2]).flat(),out=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,uvs,preserveSharpEdges:false});
 assert.ok(out.collapses>0,JSON.stringify(out));assert.ok(out.triangleCount<s.indices.length/3);assert.equal(out.targetReached,true);
 assert.equal(out.uvs.length,out.vertexCount*2);assert.ok(out.uvs.every(Number.isFinite));
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("QEM Decimate protects boundaries and is deterministic",()=>{
 const p=[0,0,0,1,0,0,2,0,0,0,1,0,1,1,0,2,1,0,0,2,0,1,2,0,2,2,0],ix=[0,1,4,0,4,3,1,2,5,1,5,4,3,4,7,3,7,6,4,5,8,4,8,7];
 const locked=buildQuadricDecimateGeometry(p,ix,{targetRatio:.5,preserveBoundaries:true});
 assert.equal(locked.collapses,0);assert.equal(locked.targetReached,false);
 const s=box(),a=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,preserveSharpEdges:false}),b=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,preserveSharpEdges:false});
 assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
});
test("QEM Decimate preserves material seams and rejects invalid/non-manifold input",()=>{
 const s=box(),materials=[0,0,1,1,2,2,3,3,4,4,5,5],out=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,faceMaterials:materials,preserveSharpEdges:false});
 assert.equal(out.collapses,0);
 assert.throws(()=>buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:1}),/targetRatio/i);
 assert.throws(()=>buildQuadricDecimateGeometry([0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1],[0,1,2,1,0,3,0,1,4],{targetRatio:.5}),/non-manifold/i);
});
