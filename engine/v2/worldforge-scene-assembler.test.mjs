import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldForgeBlueprint } from './worldforge-blueprint.mjs';
import { createWorldForgeArtifact } from './worldforge-artifact-contracts.mjs';
import { assembleWorldForgeScene, validateAssembledWorldForgeScene } from './worldforge-scene-assembler.mjs';

const make=()=>createWorldForgeBlueprint({id:'assembly',status:'approved',sources:[{id:'drawing',type:'drawing',name:'Plan'}],entities:[{id:'bridge',kind:'bridge',locked:true,position:{x:12,y:34,z:0},parameterSources:{position:['drawing']},artifactId:'bridge-model'}],bounds:{min:{x:0,y:0,z:-10},max:{x:100,y:200,z:10}}});
const model=()=>createWorldForgeArtifact({id:'bridge-model',kind:'model',name:'Bridge',sourceIds:['drawing'],dependencies:['bridge'],bounds:{min:{x:-2,y:-10,z:-1},max:{x:2,y:10,z:3}}});

test('assembler builds deterministic scene from approved Blueprint and validated artifact contracts',()=>{
 const scene=assembleWorldForgeScene({blueprint:make(),artifacts:[model()]});
 assert.equal(scene.placements[0].position.y,34);
 assert.deepEqual(scene.assembly.artifactOrder,['bridge-model']);
 assert.equal(validateAssembledWorldForgeScene(scene),scene);
});
test('assembler blocks draft Blueprint and unresolved artifacts',()=>{
 const draft=make();draft.status='draft';
 assert.throws(()=>assembleWorldForgeScene({blueprint:draft}),/not build-ready/);
 assert.throws(()=>assembleWorldForgeScene({blueprint:make(),artifacts:[]}),/missing artifact/);
});
test('assembler preserves source coordinates and never repairs invalid positions',()=>{
 const scene=assembleWorldForgeScene({blueprint:make(),artifacts:[model()]});
 assert.deepEqual(scene.placements[0].position,{x:12,y:34,z:0});
 scene.placements[0].position.x=NaN;
 assert.throws(()=>validateAssembledWorldForgeScene(scene),/Invalid assembled placement/);
});
