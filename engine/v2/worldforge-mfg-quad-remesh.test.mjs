import test from "node:test";
import assert from "node:assert/strict";
import {buildDualContouringQuadRemeshGeometry} from "./worldforge-mfg-quad-remesh.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";
function box(){return {positions:[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};}
test("Dual-contouring Quad Remesh produces a closed quad-dominant surface",()=>{
 const s=box(),out=buildDualContouringQuadRemeshGeometry(s.positions,s.indices,{cellSize:.2,maxSamples:5000,maxDistanceTests:100000,maxRayTests:100000,maxQuads:10000});
 assert.ok(out.quadCount>0);assert.equal(out.triangleCount,out.quadCount*2);assert.equal(out.quadRatio,1);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);assert.ok(out.positions.every(Number.isFinite));
 assert.equal(out.uvs,null);
});
test("Dual-contouring Quad Remesh is deterministic and budgeted",()=>{
 const s=box(),a=buildDualContouringQuadRemeshGeometry(s.positions,s.indices,{cellSize:.25}),b=buildDualContouringQuadRemeshGeometry(s.positions,s.indices,{cellSize:.25});
 assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.quadFaces,b.quadFaces);
 assert.throws(()=>buildDualContouringQuadRemeshGeometry([0,0,0,1,0,0,0,1,0],[0,1,2],{cellSize:.2}),/closed two-manifold/i);
 assert.throws(()=>buildDualContouringQuadRemeshGeometry(s.positions,s.indices,{cellSize:0}),/positive/i);
 assert.throws(()=>buildDualContouringQuadRemeshGeometry(s.positions,s.indices,{cellSize:.001,maxSamples:100}),/maxSamples/i);
});
