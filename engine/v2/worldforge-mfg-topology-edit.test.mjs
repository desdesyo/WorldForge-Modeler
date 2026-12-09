import test from "node:test";
import assert from "node:assert/strict";
import {buildWeldVerticesGeometry,buildFillBoundaryHoleGeometry} from "./worldforge-mfg-topology-edit.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";

test("Weld merges coincident duplicated vertices and preserves closed topology",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],ix=[4,2,1,0,1,3,0,3,2,1,2,3];
 const out=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,preserveUVSeams:false,preserveMaterialSeams:false});
 assert.equal(out.weldedVertices,1);
 assert.equal(out.triangleCount,4);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("Weld keeps UV seams and material seams when requested",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],ix=[4,2,1,0,1,3,0,3,2,1,2,3];
 const uv=[0,0,1,0,0,1,0,0,.5,.5];
 const out=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,uvs:uv,preserveUVSeams:true,preserveMaterialSeams:false});
 assert.equal(out.weldedVertices,0);
 const materials=buildWeldVerticesGeometry(p,ix,{tolerance:1e-6,faceMaterials:[0,1,1,1],preserveUVSeams:false,preserveMaterialSeams:true});
 assert.equal(materials.weldedVertices,0);
});
test("Weld rejects invalid tolerance and atomically refuses empty result",()=>{
 assert.throws(()=>buildWeldVerticesGeometry([0,0,0,1,0,0,0,1,0],[0,1,2],{tolerance:0}),/positive/i);
 assert.throws(()=>buildWeldVerticesGeometry([0,0,0,0,0,0,0,0,0],[0,1,2],{tolerance:1}),/remove every/i);
});
test("Fill Holes caps an explicitly selected planar boundary and closes a tetrahedron",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,0,1],ix=[0,2,1,0,1,3,1,2,3];
 const out=buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[0,2,3]});
 assert.equal(out.addedTriangles,1);
 assert.equal(out.remainingBoundaryLoops,0);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 const rotated=buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[2,3,0,1]});
 assert.equal(inspectMfgTopology(rotated).isClosedManifold,true);
});
test("Fill Holes refuses unknown, non-planar and non-manifold loops",()=>{
 const p=[0,0,0,1,0,0,1,1,0,0,1,0,.5,.5,1],ix=[0,1,4,1,2,4,2,3,4,3,0,4];
 assert.throws(()=>buildFillBoundaryHoleGeometry(p,ix,{boundaryLoop:[0,1,2]}),/exactly match/i);
 const warped=[0,0,0,1,0,0,1,1,0,0,1,.2,.5,.5,1];
 assert.throws(()=>buildFillBoundaryHoleGeometry(warped,ix,{boundaryLoop:[0,1,2,3],planarityTolerance:0}),/non-planar/i);
 const nonManifold=[0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1];
 assert.throws(()=>buildFillBoundaryHoleGeometry(nonManifold,[0,1,2,1,0,3,0,1,4],{boundaryLoop:[1,2,0]}),/non-manifold/i);
});
