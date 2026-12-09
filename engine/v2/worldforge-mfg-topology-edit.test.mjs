import test from "node:test";
import assert from "node:assert/strict";
import {buildWeldVerticesGeometry,buildFillBoundaryHoleGeometry} from "./worldforge-mfg-topology-edit.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";

test("Weld merges coincident duplicated vertices and preserves closed topology",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,0,0,0,1,1,0,0,0,1,0];
 const ix=[0,1,2,3,5,4,3,4,6,3,6,5];
 const out=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,preserveUVSeams:false,preserveMaterialSeams:false});
 assert.ok(out.weldedVertices>=1);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 assert.equal(out.triangleCount,4);
});
test("Weld keeps UV seams and material seams when requested",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,0,0,0,1,1,0,0,0,1,0],ix=[0,1,2,3,5,4,3,4,6,3,6,5];
 const uv=[0,0,1,0,0,1,.5,.5,1,0,1,1,0,1];
 const out=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,uvs:uv,preserveUVSeams:true,preserveMaterialSeams:false});
 assert.equal(out.weldedVertices,0);
 const materials=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,faceMaterials:[0,1,1,1],preserveUVSeams:false,preserveMaterialSeams:true});
 assert.equal(materials.weldedVertices,0);
});
test("Weld rejects invalid tolerance and atomically refuses empty result",()=>{
 assert.throws(()=>buildWeldVerticesGeometry([0,0,0,1,0,0,0,1,0],[0,1,2],{tolerance:0}),/positive/i);
 assert.throws(()=>buildWeldVerticesGeometry([0,0,0,0,0,0,0,0,0],[0,1,2],{tolerance:1}),/remove every/i);
});
test("Fill Holes caps an explicitly selected planar boundary and closes tetrahedron",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,1],ix=[0,2,1,0,1,3,1,2,3];
 const out=buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[0,2,1]});
 assert.equal(out.addedTriangles,1);
 assert.equal(out.remainingBoundaryLoops,0);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("Fill Holes refuses ambiguous, unknown and non-planar loops",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,1],ix=[0,2,1,0,1,3,1,2,3];
 assert.throws(()=>buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[0,1,2]}),/exactly match/i);
 assert.throws(()=>buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[0,2,1],planarityTolerance:0}),/non-planar/i);
});
