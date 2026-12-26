import test from "node:test";
import assert from "node:assert/strict";
import {buildFaceExtrudeGeometry,buildFaceInsetGeometry,buildFaceRegionInsetGeometry} from "./worldforge-mfg-face-operations.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";
function tetra(){return {positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};}
test("Face Extrude creates a manifold raised cap and side walls",()=>{
 const s=tetra(),out=buildFaceExtrudeGeometry(s.positions,s.indices,{faceIndices:[0],distance:.2});
 assert.equal(out.selectedFaces,1);assert.equal(out.boundaryEdges,3);assert.equal(out.triangleCount,10);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);assert.equal(out.uvPreserved,false);
});
test("Face Extrude supports connected regions and rejects invalid selection",()=>{
 const s=tetra(),out=buildFaceExtrudeGeometry(s.positions,s.indices,{faceIndices:[0,1],distance:-.1});
 assert.equal(out.selectedFaces,2);assert.equal(out.boundaryEdges,4);assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 assert.throws(()=>buildFaceExtrudeGeometry(s.positions,s.indices,{faceIndices:[9],distance:.1}),/out of range/i);
 assert.throws(()=>buildFaceExtrudeGeometry(s.positions,s.indices,{faceIndices:[0],distance:0}),/non-zero/i);
});
test("Face Inset offsets one triangle, clamps overlap and keeps a closed manifold",()=>{
 const s=tetra(),out=buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0],width:.05});
 assert.equal(out.faceIndex,0);assert.equal(out.selectedFaces,1);assert.equal(out.triangleCount,10);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);assert.equal(out.operation,"single-face-inset");
 const wide=buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0],width:10,clampOverlap:true});
 assert.equal(wide.clamped,true);assert.equal(wide.clampedFaces,1);assert.ok(wide.width<10);
 assert.equal(inspectMfgTopology(wide).isClosedManifold,true);
 assert.throws(()=>buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0],width:10,clampOverlap:false}),/inradius/i);
});
test("Face Inset supports multiple adjacent selected faces without opening topology",()=>{
 const s=tetra(),beforePositions=s.positions.slice(),beforeIndices=s.indices.slice();
 const out=buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0,1],width:.05});
 assert.deepEqual(out.faceIndices,[0,1]);assert.equal(out.selectedFaces,2);
 assert.equal(out.operation,"individual-faces-inset");assert.equal(out.triangleCount,16);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 assert.deepEqual(s.positions,beforePositions);assert.deepEqual(s.indices,beforeIndices);
 assert.equal(out.faceResults.length,2);
});
test("Face Inset validates multi-face selection and applies per-face overlap clamps",()=>{
 const s=tetra();
 const out=buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0,1,2],width:10,clampOverlap:true});
 assert.equal(out.clampedFaces,3);assert.equal(out.faceResults.length,3);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 assert.throws(()=>buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0,0],width:.05}),/duplicates/i);
 assert.throws(()=>buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[9],width:.05}),/out of range/i);
 assert.throws(()=>buildFaceInsetGeometry(s.positions,s.indices,{faceIndices:[0,1],width:10,clampOverlap:false}),/inradius/i);
});

function cube(){
 return {positions:[-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1],
 indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};
}
test("Region Inset offsets one connected coplanar multi-triangle region as one boundary",()=>{
 const s=cube(),beforePositions=s.positions.slice(),beforeIndices=s.indices.slice();
 const out=buildFaceRegionInsetGeometry(s.positions,s.indices,{faceIndices:[0,1],width:.1});
 assert.equal(out.operation,"connected-region-inset");assert.equal(out.selectedFaces,2);assert.equal(out.boundaryEdges,4);
 assert.equal(out.capTriangles,2);assert.equal(out.triangleCount,20);assert.equal(out.vertexCount,12);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
 assert.deepEqual(s.positions,beforePositions);assert.deepEqual(s.indices,beforeIndices);
});
test("Region Inset clamps collapse and rejects disconnected, curved and invalid regions",()=>{
 const s=cube();
 const clamped=buildFaceRegionInsetGeometry(s.positions,s.indices,{faceIndices:[0,1],width:4,clampOverlap:true});
 assert.equal(clamped.clamped,true);assert.ok(clamped.width<4);assert.equal(inspectMfgTopology(clamped).isClosedManifold,true);
 assert.throws(()=>buildFaceRegionInsetGeometry(s.positions,s.indices,{faceIndices:[0,1],width:4,clampOverlap:false}),/overlap or collapse/i);
 assert.throws(()=>buildFaceRegionInsetGeometry(s.positions,s.indices,{faceIndices:[0,2],width:.1}),/connected face region/i);
 const t=tetra();assert.throws(()=>buildFaceRegionInsetGeometry(t.positions,t.indices,{faceIndices:[0,1],width:.05}),/coplanar/i);
 assert.throws(()=>buildFaceRegionInsetGeometry(s.positions,s.indices,{faceIndices:[0,0],width:.1}),/duplicates/i);
});
