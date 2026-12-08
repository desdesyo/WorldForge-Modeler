import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldForgeBlueprint } from './worldforge-blueprint.mjs';
import { createWorldForgeArtifact } from './worldforge-artifact-contracts.mjs';
import { assembleWorldForgeScene } from './worldforge-scene-assembler.mjs';
import { createWorldForgeRuntimePackage, validateWorldForgeRuntimePackage, instantiateWorldForgeRuntimePackage } from './worldforge-runtime-adapter.mjs';

const scene=()=>assembleWorldForgeScene({blueprint:createWorldForgeBlueprint({id:'runtime',status:'approved',sources:[{id:'drawing',type:'drawing',name:'Plan'}],entities:[{id:'bridge',kind:'bridge',locked:true,position:{x:10,y:25,z:4},parameterSources:{position:['drawing']},artifactId:'bridge'}]}),artifacts:[createWorldForgeArtifact({id:'bridge',kind:'structure',name:'Bridge',sourceIds:['drawing'],dependencies:['bridge'],bounds:{min:{x:-1,y:-3,z:0},max:{x:1,y:3,z:4}},validation:{passed:true,issues:[]}})]});

test('runtime adapter converts author XYZ to Babylon XYZ only at export boundary',()=>{
 const pkg=createWorldForgeRuntimePackage(scene());
 assert.deepEqual(pkg.entities[0].position,{x:10,y:4,z:25});
 assert.equal(pkg.qa.coordinateRoundTripPassed,true);
 assert.equal(validateWorldForgeRuntimePackage(pkg),pkg);
});
test('runtime adapter blocks non-approved Blueprint before export',()=>{
 const s=scene();s.blueprint.status='draft';
 assert.throws(()=>createWorldForgeRuntimePackage(s),/Runtime export blocked/);
});
test('runtime package validator rejects bad coordinates',()=>{
 const pkg=createWorldForgeRuntimePackage(scene());pkg.entities[0].position.y=Infinity;
 assert.throws(()=>validateWorldForgeRuntimePackage(pkg),/invalid Babylon coordinates/);
});


test('runtime export and package validation reject artifacts without explicit QA pass',()=>{
 const s=scene();
 s.artifacts[0].validation={passed:false,issues:['missing visual QA']};
 assert.throws(()=>createWorldForgeRuntimePackage(s),/artifacts have not passed QA/);
 const good=scene(),pkg=createWorldForgeRuntimePackage(good);
 pkg.artifacts[0].validation={passed:false,issues:['missing visual QA']};
 assert.throws(()=>validateWorldForgeRuntimePackage(pkg),/without passing QA/);
});


test('runtime export refuses model artifacts that reference local IndexedDB bytes without embedding them',()=>{
 const s=scene();
 s.artifacts.push({format:'solo-worldforge-artifact',version:1,id:'model-local',kind:'model',name:'Local-only model',sourceIds:[],units:'m',coordinateSystem:'author-xyz',bounds:{min:{x:0,y:0,z:0},max:{x:1,y:1,z:1}},pivot:{x:0,y:0,z:0},dependencies:[],metrics:{},validation:{passed:true,issues:[]},payload:{assetId:'local-1',url:'local://worldforge-bridge/local-1',binaryBase64:null,byteLength:null}});
 assert.throws(()=>createWorldForgeRuntimePackage(s),/must embed their GLB bytes/);
});


test('Babylon runtime loader consumes embedded model bytes, heightfield and shared PBR materials',async()=>{
 const pkg=createWorldForgeRuntimePackage(scene());
 pkg.artifacts[0].kind='terrain';
 pkg.artifacts[0].id='terrain-1';
 pkg.artifacts[0].metrics={segmentsX:1,segmentsZ:1};
 pkg.artifacts[0].bounds={min:{x:0,y:0,z:-2},max:{x:10,y:20,z:4}};
 pkg.artifacts[0].payload={heights:[0,.25,.5,1],minHeight:-2,maxHeight:4};
 pkg.artifacts.push({format:'solo-worldforge-artifact',version:1,id:'material-1',kind:'material',name:'Wet ground',sourceIds:['drawing'],units:'m',coordinateSystem:'author-xyz',bounds:{min:{x:0,y:0,z:0},max:{x:0,y:0,z:0}},pivot:{x:0,y:0,z:0},dependencies:[],metrics:{},validation:{passed:true,issues:[]},payload:{libraryRecordId:'wet',libraryVersion:1,metadata:{roughness:.4,metallic:.1},textureDataUrl:'data:image/png;base64,AA==',ormTextureDataUrl:'data:image/png;base64,AA==',layers:[{id:'base'}]}});
 pkg.artifacts.push({format:'solo-worldforge-artifact',version:1,id:'model-1',kind:'model',name:'Authored model',sourceIds:['drawing'],units:'m',coordinateSystem:'author-xyz',bounds:{min:{x:0,y:0,z:0},max:{x:1,y:1,z:1}},pivot:{x:0,y:0,z:0},dependencies:['bridge'],metrics:{},validation:{passed:true,issues:[]},payload:{assetId:'asset-1',url:'local://asset',binaryBase64:'R0xGQg==',mimeType:'model/gltf-binary',byteLength:4}});
 pkg.entities[0].artifactId='model-1';
 class FakeMesh{constructor(name,sc){this.name=name;this.scene=sc;this.position={x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z}};this.metadata={};this.vertices=0;}getTotalVertices(){return this.vertices}}
 class FakeTransformNode extends FakeMesh{}
 class FakeVertexData{applyToMesh(mesh){mesh.vertices=this.positions.length/3;mesh.geometry=this}}
 class FakePBRMaterial{constructor(name){this.name=name}}
 class FakeTexture{constructor(url){this.url=url}}
 const B={Mesh:FakeMesh,TransformNode:FakeTransformNode,VertexData:Object.assign(FakeVertexData,{ComputeNormals:(p,i,n)=>{for(let k=0;k<p.length;k++)n[k]=0}}),PBRMaterial:FakePBRMaterial,Texture:FakeTexture,Color3:class{constructor(r,g,b){Object.assign(this,{r,g,b})}},SceneLoader:{ImportMeshAsync:async()=>({meshes:[Object.assign(new FakeMesh('model',{}),{vertices:3})],transformNodes:[]})}};
 const result=await instantiateWorldForgeRuntimePackage(B,{},pkg);
 assert.equal(result.qa.complete,true);
 assert.equal(result.qa.artifactsLoaded,3);
 assert.equal(result.qa.meshCount,2);
 assert.equal(result.materials.size,1);
 assert.equal([...result.materials.values()][0].useRoughnessFromMetallicTextureGreen,true);
 assert.equal([...result.materials.values()][0].useMetallnessFromMetallicTextureBlue,true);
 assert.equal(result.roots[1].position.x,pkg.entities[0].position.x);
});
