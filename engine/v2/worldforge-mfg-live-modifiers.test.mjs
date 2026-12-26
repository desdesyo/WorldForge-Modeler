import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMfgModifierStack, createMfgLiveModifierStack } from "./worldforge-mfg-live-modifiers.mjs";

const square={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3],uvs:[0,0,1,0,1,1,0,1]};

test("live modifier evaluation composes Mirror, Array and Subdivision in stack order",()=>{
 const mirrored=evaluateMfgModifierStack(square,[{type:"mirror",axis:"x",offset:0}]);
 assert.equal(mirrored.triangleCount,4);
 const arrayed=evaluateMfgModifierStack(square,[{type:"array",axis:"x",count:3,spacing:2}]);
 assert.equal(arrayed.triangleCount,6);
 assert.equal(arrayed.vertexCount,12);
 const subdivided=evaluateMfgModifierStack(square,[{type:"subdivision",levels:1}],{maxTriangles:100});
 assert.equal(subdivided.triangleCount,8);
 assert.equal(subdivided.uvs.length,subdivided.vertexCount*2);
 assert.throws(()=>evaluateMfgModifierStack(square,[{type:"subdivision",levels:3}],{maxTriangles:20}),/budget/i);
});

test("disabled modifiers are skipped and reordering changes the evaluated result",()=>{
 const a=evaluateMfgModifierStack(square,[{type:"array",axis:"x",count:2,spacing:3},{type:"mirror",axis:"x",offset:0}]);
 const b=evaluateMfgModifierStack(square,[{type:"mirror",axis:"x",offset:0},{type:"array",axis:"x",count:2,spacing:3}]);
 assert.notDeepEqual(a.positions,b.positions);
 const disabled=evaluateMfgModifierStack(square,[{type:"subdivision",enabled:false}]);
 assert.deepEqual(disabled.positions,square.positions);
 assert.deepEqual(disabled.indices,square.indices);
});

test("Babylon live stack updates preview immediately, preserves source until Apply, and can discard",()=>{
 const vec=()=>({x:0,y:0,z:0,copyFrom(v){this.x=v.x;this.y=v.y;this.z=v.z;}});
 class Mesh{constructor(name){this.name=name;this.position=vec();this.rotation=vec();this.scaling={x:1,y:1,z:1,copyFrom(v){Object.assign(this,v);}};this.isVisible=true;this.uniqueId=1;this.subMeshes=[];}dispose(){this.disposed=true;}setVerticesData(k,v){this.buffers??={};this.buffers[k]=Array.from(v);}setIndices(v){this.indices=Array.from(v);}refreshBoundingInfo(){}}
 class VertexData{applyToMesh(mesh){mesh.buffers={position:this.positions,normal:this.normals,uv:this.uvs};mesh.indices=this.indices;}}
 VertexData.ComputeNormals=(p,i,n)=>{for(let k=0;k<p.length;k++)n[k]=0;};
 class SubMesh{constructor(materialIndex,verticesStart,verticesCount,indexStart,indexCount,mesh){this.materialIndex=materialIndex;this.verticesStart=verticesStart;this.verticesCount=verticesCount;this.indexStart=indexStart;this.indexCount=indexCount;mesh.subMeshes.push(this);}}\n const B={Mesh,VertexData,SubMesh,VertexBuffer:{PositionKind:"position",UVKind:"uv",NormalKind:"normal"}};
 const scene={},source=new Mesh("source");source.material={};source.parent={};source.getVerticesData=k=>k==="position"?square.positions:k==="uv"?square.uvs:null;source.getIndices=()=>square.indices;
 let updates=0;const stack=createMfgLiveModifierStack(B,scene,source,{onUpdate:()=>updates++});
 const id=stack.add("subdivision",{levels:1});
 assert.equal(source.isVisible,false);
 assert.equal(stack.preview.buffers.position.length/3,9);
 stack.update(id,{levels:2});
 assert.equal(stack.preview.indices.length/3,32);
 stack.add("array",{axis:"x",count:2,spacing:2});
 assert.equal(stack.preview.indices.length/3,64);
 stack.move(id,1);
 assert.equal(updates,4);
 const applied=stack.apply();
 assert.equal(applied.triangles,64);
 assert.equal(source.isVisible,true);
 assert.equal(source.indices.length/3,64);
 assert.equal(stack.preview,null);
 assert.equal(stack.modifiers.length,0);
 const discard=createMfgLiveModifierStack(B,scene,source);
 discard.add("mirror");
 discard.dispose();
 assert.equal(source.isVisible,true);
});


test("rounded-edge modifier creates a width-controlled bevel on a closed mesh",()=>{
 const solid={positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
 const rounded=evaluateMfgModifierStack(solid,[{type:"rounding",width:.02}],{maxTriangles:100});
 const subdivided=evaluateMfgModifierStack(solid,[{type:"subdivision",levels:1}],{maxTriangles:100});
 assert.ok(rounded.triangleCount>solid.indices.length/3);
 assert.notDeepEqual(rounded.positions,subdivided.positions);
 assert.notDeepEqual(rounded.positions,solid.positions);
 assert.equal(rounded.uvs,null);
 const wider=evaluateMfgModifierStack(solid,[{type:"rounding",width:.08}],{maxTriangles:100});
 assert.notDeepEqual(rounded.positions,wider.positions);
 assert.throws(()=>evaluateMfgModifierStack(square,[{type:"rounding",width:.02}],{maxTriangles:100}),/closed/i);
});

test("region deformation affects only vertices inside the selected mask",()=>{
 const deformed=evaluateMfgModifierStack(square,[{type:"deform",deformMode:"translate",region:{shape:"sphere",center:{x:0,y:0,z:0},radius:.8},vector:{x:0,y:0,z:.5},falloff:.1}]);
 assert.equal(deformed.positions[2],.5);
 assert.equal(deformed.positions[5],0);
 assert.equal(deformed.positions[8],0);
 assert.equal(deformed.positions[11],0);
 assert.notDeepEqual(deformed.positions,square.positions);
});
test("region deformation validates selection bounds and supports scale and rotation",()=>{
 assert.throws(()=>evaluateMfgModifierStack(square,[{type:"deform",deformMode:"translate",region:{shape:"box",min:{x:1,y:0,z:0},max:{x:0,y:1,z:1}},vector:{x:1,y:0,z:0}}]),/bounds/i);
 const scaled=evaluateMfgModifierStack(square,[{type:"deform",deformMode:"scale",region:{shape:"box",min:{x:-1,y:-1,z:-1},max:{x:2,y:2,z:1}},vector:{x:2,y:1,z:1},pivot:{x:0,y:0,z:0},falloff:0}]);
 assert.equal(scaled.positions[3],2);
 const rotated=evaluateMfgModifierStack(square,[{type:"deform",deformMode:"rotate",region:{shape:"sphere",center:{x:0,y:0,z:0},radius:2},vector:{x:0,y:0,z:90},pivot:{x:0,y:0,z:0},falloff:0}]);
 assert.ok(Math.abs(rotated.positions[3])<1e-8);
 assert.ok(Math.abs(rotated.positions[4]-1)<1e-8);
});

test("live bevel preview and Apply preserve UV0 and MultiMaterial submesh assignments",()=>{
 const vec=()=>({x:0,y:0,z:0,copyFrom(v){this.x=v.x;this.y=v.y;this.z=v.z;}});
 class Mesh{constructor(name){this.name=name;this.position=vec();this.rotation=vec();this.scaling={x:1,y:1,z:1,copyFrom(v){Object.assign(this,v);}};this.isVisible=true;this.subMeshes=[];}dispose(){this.disposed=true;}getVerticesData(k){return this.buffers?.[k]||null;}getIndices(){return this.indices||[];}setVerticesData(k,v){this.buffers??={};this.buffers[k]=Array.from(v);}setIndices(v){this.indices=Array.from(v);}refreshBoundingInfo(){}}
 class VertexData{applyToMesh(mesh){mesh.buffers={position:this.positions,normal:this.normals,uv:this.uvs};mesh.indices=this.indices;}}
 VertexData.ComputeNormals=(p,i,n)=>{for(let k=0;k<p.length;k++)n[k]=0;};
 class SubMesh{constructor(materialIndex,verticesStart,verticesCount,indexStart,indexCount,mesh){this.materialIndex=materialIndex;this.indexStart=indexStart;this.indexCount=indexCount;mesh.subMeshes.push(this);}}
 const B={Mesh,VertexData,SubMesh,VertexBuffer:{PositionKind:"position",UVKind:"uv",NormalKind:"normal"}};
 const p=[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],ix=[0,2,1,0,1,3,0,3,2,1,2,3],uv=[0,0,1,0,1,1,0,1];
 const source=new Mesh("multi-material-source");source.material={subMaterials:[{id:0},{id:1},{id:2}]};source.parent={};
 source.buffers={position:p,uv};source.indices=ix;
 source.subMeshes=[{materialIndex:0,indexStart:0,indexCount:6},{materialIndex:1,indexStart:6,indexCount:6}];
 const stack=createMfgLiveModifierStack(B,{},source);
 stack.add("rounding",{width:.04,segments:2,bevelMaterialIndex:2});
 const preview=stack.preview;
 assert.equal(preview.buffers.uv.length,preview.buffers.position.length/3*2);
 assert.deepEqual(new Set(preview.subMeshes.map(item=>item.materialIndex)),new Set([0,1,2]));
 stack.apply();
 assert.equal(source.buffers.uv.length,source.buffers.position.length/3*2);
 assert.deepEqual(new Set(source.subMeshes.map(item=>item.materialIndex)),new Set([0,1,2]));
 assert.equal(source.material.subMaterials.length,3);
 assert.throws(()=>createMfgLiveModifierStack(B,{},source).add("rounding",{width:.04,bevelMaterialIndex:3}),/outside the source material list/i);
});
