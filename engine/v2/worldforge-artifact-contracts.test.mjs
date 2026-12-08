import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldForgeArtifact, validateWorldForgeArtifact, validateWorldForgeArtifactSet } from './worldforge-artifact-contracts.mjs';
import { createWorldForgeBlueprint } from './worldforge-blueprint.mjs';

const bounds={min:{x:-2,y:-3,z:0},max:{x:2,y:3,z:5}};
const artifact=(overrides={})=>createWorldForgeArtifact({id:'terrain-1',kind:'terrain',name:'Terrain',bounds,...overrides});
const blueprint=()=>createWorldForgeBlueprint({id:'contract-test',sources:[{id:'drawing',type:'drawing',name:'Plan'}],entities:[{id:'ground',kind:'terrain'}]});

test('artifact contract stores canonical author XYZ bounds, pivot, dependencies and validation',()=>{
 const a=artifact({sourceIds:['drawing'],dependencies:['ground'],metrics:{vertices:120},payload:{heightSamples:[0,1,2]}});
 assert.equal(validateWorldForgeArtifact(a,{blueprint:blueprint()}),a);
 assert.equal(a.coordinateSystem,'author-xyz');
});
test('artifact contract rejects unsupported coordinates and malformed bounds',()=>{
 assert.throws(()=>artifact({coordinateSystem:'babylon-xyz'}),/canonical author XYZ/);
 assert.throws(()=>artifact({bounds:{min:{x:0,y:0,z:0},max:{x:0,y:0,z:-1}}}),/ordered XYZ/);
});
test('artifact provenance and dependencies must resolve against Blueprint',()=>{
 assert.throws(()=>validateWorldForgeArtifact(artifact({sourceIds:['missing']}),{blueprint:blueprint()}),/unknown Blueprint source/);
 assert.throws(()=>validateWorldForgeArtifact(artifact({dependencies:['missing']}),{blueprint:blueprint()}),/unknown Blueprint entity/);
});
test('artifact set rejects duplicate ids',()=>{
 assert.throws(()=>validateWorldForgeArtifactSet([artifact(),artifact()]),/Duplicate artifact id/);
});
