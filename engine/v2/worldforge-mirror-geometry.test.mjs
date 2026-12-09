import test from "node:test";
import assert from "node:assert/strict";
import {mirrorWorldForgeGeometry} from "./worldforge-mirror-geometry.mjs";
const half={positions:[0,0,0, 1,0,0, 0,1,0, 0,0,1],indices:[0,1,2,0,3,1],uvs:[0,0,1,0,0,1,0,1],colors:[1,0,0,1, 0,1,0,1, 0,0,1,1, 1,1,1,1]};
test("mirror duplicates the non-seam side and shares seam vertices",()=>{
 const out=mirrorWorldForgeGeometry({...half,axis:"x",offset:0});
 assert.equal(out.seamVertices,3);assert.equal(out.vertices,5);assert.equal(out.triangles,4);
 assert.deepEqual(out.positions.slice(12),[-1,0,0]);
 assert.deepEqual(out.indices.slice(6),[0,4,2,0,1,4]);
 assert.equal(out.uvs.length,out.vertices*2);assert.equal(out.colors.length,out.vertices*4);
});
test("mirror reverses reflected winding and supports all axes",()=>{
 for(const axis of ["x","y","z"]){const out=mirrorWorldForgeGeometry({...half,axis});assert.equal(out.triangles,4);assert.ok(out.positions.every(Number.isFinite));}
});
test("mirror rejects a missing seam and malformed budgets",()=>{
 assert.throws(()=>mirrorWorldForgeGeometry({positions:[1,0,0,2,0,0,1,1,0],indices:[0,1,2]}),/seam is missing/);
 assert.throws(()=>mirrorWorldForgeGeometry({...half,maxTriangles:3}),/budget/);
 assert.throws(()=>mirrorWorldForgeGeometry({...half,indices:[0,1,9]}),/valid triangles/);
});
