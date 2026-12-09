import test from "node:test";
import assert from "node:assert/strict";
import {buildQuadricDecimateGeometry} from "./worldforge-mfg-decimate.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";
function tetra(){return {positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};}
test("QEM Decimate reduces a closed solid and returns a manifold indexed mesh",()=>{
 const s=tetra(),uvs=[0,0,1,0,1,1,0,1],out=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,uvs,preserveSharpEdges:false});
 assert.ok(out.collapses>0);assert.ok(out.triangleCount<s.indices.length/3);assert.equal(out.targetReached,true);
 assert.equal(out.uvs.length,out.vertexCount*2);assert.ok(out.uvs.every(Number.isFinite));
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("QEM Decimate protects boundaries and is deterministic",()=>{
 const p=[0,0,0,1,0,0,1,1,0,0,1,0],ix=[0,1,2,0,2,3],out=buildQuadricDecimateGeometry(p,ix,{targetRatio:.5,preserveBoundaries:true});
 assert.equal(out.collapses,0);assert.equal(out.targetReached,false);
 const s=tetra(),a=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,preserveSharpEdges:false}),b=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,preserveSharpEdges:false});
 assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.indices,b.indices);
});
test("QEM Decimate preserves material seams and rejects invalid/non-manifold input",()=>{
 const s=tetra(),out=buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:.5,faceMaterials:[0,1,0,1],preserveSharpEdges:false});
 assert.equal(out.collapses,0);
 assert.throws(()=>buildQuadricDecimateGeometry(s.positions,s.indices,{targetRatio:1}),/targetRatio/i);
 assert.throws(()=>buildQuadricDecimateGeometry([0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1],[0,1,2,1,0,3,0,1,4],{targetRatio:.5}),/non-manifold/i);
});
