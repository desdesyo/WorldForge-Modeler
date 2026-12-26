import test from "node:test";
import assert from "node:assert/strict";
import {buildMirroredGeometry,buildArrayOffsets,buildLoopSubdivisionGeometry,buildBeveledGeometry,createMfgGeometryVariant,createMfgArrayVariants} from "./worldforge-mfg-geometry-tools.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";

test("Mirror reflects actual vertex positions and reverses face winding",()=>{
 const result=buildMirroredGeometry([1,0,0,2,0,0,1,1,0],[0,1,2],{axis:"x",offset:0,uvs:[0,0,1,0,0,1]});
 assert.deepEqual(result.positions,[-1,0,0,-2,0,0,-1,1,0]);
 assert.deepEqual(result.indices,[0,2,1]);
 assert.equal(result.triangleCount,1);
 assert.deepEqual(result.uvs,[0,0,1,0,0,1]);
});
test("Array creates deterministic non-zero offsets and rejects unsafe counts",()=>{
 assert.deepEqual(buildArrayOffsets({count:3,axis:"z",spacing:1.5}),[{index:1,x:0,y:0,z:1.5},{index:2,x:0,y:0,z:3}]);
 assert.throws(()=>buildArrayOffsets({count:1}),/count/i);
 assert.throws(()=>buildArrayOffsets({count:33}),/count/i);
});
test("Loop subdivision smooths a closed tetrahedron and creates four child triangles per face",()=>{
 const p=[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1];
 const ix=[0,2,1,0,1,3,0,3,2,1,2,3];
 const result=buildLoopSubdivisionGeometry(p,ix,{maxTriangles:100,uvs:[0,0,1,0,1,1,0,1]});
 assert.equal(result.triangleCount,16);
 assert.equal(result.vertexCount,10);
 assert.equal(result.subdivision,"Loop");
 assert.equal(result.uvs.length,result.vertexCount*2);
 assert.ok(result.uvs.every(Number.isFinite));
 assert.ok(result.positions.every(Number.isFinite));
 assert.throws(()=>buildLoopSubdivisionGeometry(p,ix,{maxTriangles:15}),/budget/i);
});
test("Loop subdivision refuses non-manifold edges",()=>{
 const p=[0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1];
 const ix=[0,1,2,1,0,3,0,1,4];
 assert.throws(()=>buildLoopSubdivisionGeometry(p,ix),/non-manifold/i);
});

test("Mirror and Loop Subdivision reject UV0 buffers with mismatched vertex counts", () => {
 const p=[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],ix=[0,2,1,0,1,3,0,3,2,1,2,3];
 assert.throws(()=>buildMirroredGeometry(p,ix,{uvs:[0,0]}),/UV0 count/i);
 assert.throws(()=>buildLoopSubdivisionGeometry(p,ix,{uvs:[0,0]}),/UV0 count/i);
});

test("Babylon geometry variant creates a separate mesh and preserves UV0 and PBR material", () => {
 const vector=()=>({x:0,y:0,z:0,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}});
 class Mesh {constructor(name,scene){this.name=name;this.scene=scene;this.position=vector();this.rotation=vector();this.scaling={x:1,y:1,z:1,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}};}}
 class VertexData {applyToMesh(mesh){mesh.data={positions:this.positions,indices:this.indices,normals:this.normals,uvs:this.uvs};}}
 VertexData.ComputeNormals=(positions,indices,normals)=>{for(let i=0;i<positions.length;i++)normals[i]=0;};
 const B={Mesh,VertexData,VertexBuffer:{PositionKind:"position",UVKind:"uv"}};
 const scene={},material={name:"PBR"},parent={name:"root"};
 const source={name:"panel",material,parent,position:vector(),rotation:vector(),scaling:{x:1,y:1,z:1},isPickable:true,metadata:{part:"panel"},getVerticesData:kind=>kind==="position"?[1,0,0,2,0,0,1,1,0]:[0,0,1,0,0,1],getIndices:()=>[0,1,2]};
 const result=createMfgGeometryVariant(B,scene,source,{operation:"mirror",axis:"x"});
 assert.notEqual(result.mesh,source);
 assert.equal(result.mesh.parent,parent);
 assert.equal(result.mesh.material,material);
 assert.deepEqual(result.mesh.data.uvs,[0,0,1,0,0,1]);
 assert.deepEqual(result.mesh.data.indices,[0,2,1]);
 assert.equal(result.mesh.metadata.worldForgeMfg.reversible,true);
 assert.equal(result.mesh.metadata.worldForgeMfg.uvCount,6);
 assert.equal("uvs" in result.mesh.metadata.worldForgeMfg,false);
});

test("Babylon Array creates independent positioned mesh instances", () => {
 const vector=()=>({x:0,y:0,z:0,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}});
 const parent={name:"root"},material={name:"PBR"};
 const source={name:"vent",parent,material,position:vector(),clone(name,newParent){return{name,parent:newParent,position:vector(),material:null,dispose(){this.disposed=true;}};}};
 const result=createMfgArrayVariants({}, {}, source,{count:3,axis:"z",spacing:.5});
 assert.equal(result.count,3);
 assert.equal(result.created.length,2);
 assert.equal(result.created[0].position.z,.5);
 assert.equal(result.created[1].position.z,1);
 assert.equal(result.created[0].material,material);
 assert.notEqual(result.created[0],result.created[1]);
});

test("Bevel creates width-controlled chamfer faces on a closed tetrahedron",()=>{
 const p=[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],ix=[0,2,1,0,1,3,0,3,2,1,2,3];
 const small=buildBeveledGeometry(p,ix,{width:.05,maxTriangles:500});
 const large=buildBeveledGeometry(p,ix,{width:.15,maxTriangles:500});
 assert.ok(small.triangleCount>ix.length/3);
 assert.equal(small.uvs,null);
 assert.ok(small.positions.every(Number.isFinite));
 assert.ok(large.positions.every(Number.isFinite));
 assert.notDeepEqual(small.positions,large.positions);
 assert.ok(small.triangleCount<=500);
 assert.throws(()=>buildBeveledGeometry(p,ix,{width:0}),/positive/i);
 assert.throws(()=>buildBeveledGeometry([0,0,0,1,0,0,0,1,0],[0,1,2],{width:.1}),/closed/i);
});

test("Bevel supports selected edges and segmented profile while preserving closed topology",()=>{
 const solid={positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
 const selected=buildBeveledGeometry(solid.positions,solid.indices,{width:.04,segments:3,profile:.8,selectedEdges:[[0,1]],maxTriangles:1000});
 assert.equal(selected.selectedEdgeCount,1);assert.equal(selected.segments,3);assert.equal(inspectMfgTopology(selected).isClosedManifold,true);
 const full=buildBeveledGeometry(solid.positions,solid.indices,{width:5,segments:2,clampOverlap:true,maxTriangles:1000});
 assert.ok(full.clampedEdges>0);assert.equal(inspectMfgTopology(full).isClosedManifold,true);
 assert.throws(()=>buildBeveledGeometry(solid.positions,solid.indices,{width:.02,segments:9}),/segments/i);
 assert.throws(()=>buildBeveledGeometry(solid.positions,solid.indices,{width:.02,selectedEdges:[[0,99]]}),/vertex-index pairs/i);
 assert.throws(()=>buildBeveledGeometry(solid.positions,solid.indices,{width:.02,angleThresholdDeg:180}),/angleThresholdDeg/i);
});

test("Bevel auto-selects hard feature edges and ignores coplanar triangulation diagonals",()=>{
 const cube={positions:[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]};
 const out=buildBeveledGeometry(cube.positions,cube.indices,{width:.02,segments:2,angleThresholdDeg:1});
 assert.equal(out.selectedEdgeCount,12);assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});


test("Bevel transfers UV0 and per-face material assignments into generated topology",()=>{
 const p=[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],ix=[0,2,1,0,1,3,0,3,2,1,2,3],uvs=[0,0,1,0,1,1,0,1],faceMaterials=[0,1,1,0];
 const result=buildBeveledGeometry(p,ix,{width:.04,segments:2,uvs,faceMaterials,bevelMaterialIndex:2,maxTriangles:1000});
 assert.equal(result.uvs.length,result.vertexCount*2);
 assert.equal(result.faceMaterials.length,result.triangleCount);
 assert.ok(result.uvs.every(Number.isFinite));
 assert.ok(new Set(result.faceMaterials).has(0));
 assert.ok(new Set(result.faceMaterials).has(1));
 assert.ok(new Set(result.faceMaterials).has(2));
 assert.equal(result.materialGroups.reduce((sum,group)=>sum+group.indexCount,0),result.indices.length);
 assert.equal(inspectMfgTopology(result).isClosedManifold,true);
 assert.throws(()=>buildBeveledGeometry(p,ix,{width:.04,uvs:[0,0],faceMaterials}),/UV0/i);
});
