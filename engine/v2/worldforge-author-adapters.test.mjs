import test from 'node:test';
import assert from 'node:assert/strict';
import { materialRecordToArtifact } from './worldforge-author-adapters.mjs';
import { buildAutonomousCartographyPlan } from './worldforge-autonomous-cartographer.mjs';
import { cartographyPlanToBlueprint } from './worldforge-blueprint-adapters.mjs';
import { cartographyPlanToArtifacts, modelRecordToArtifact } from './worldforge-author-adapters.mjs';

const plan=()=>buildAutonomousCartographyPlan('Bridge and collector with river and laboratory', {width:120,depth:160,cellSize:4});
const blueprint=()=>cartographyPlanToBlueprint(plan()).blueprint;

test('cartography author output becomes terrain and authored structure artifacts with generator provenance',()=>{
 const p=plan(),b=cartographyPlanToBlueprint(p).blueprint,result=cartographyPlanToArtifacts(p,b);
 assert.ok(result.artifacts.some(a=>a.kind==='terrain'));
 assert.ok(result.artifacts.every(a=>a.sourceIds.includes('generated-cartography-plan')));
 assert.ok(result.artifacts.every(a=>a.coordinateSystem==='author-xyz'));
 assert.ok(result.blueprint.entities.some(e=>e.artifactId==='cartography-bridge')||!p.bridge?.start);
});
test('modeler output binds to an explicit Blueprint entity and retains user asset metadata',()=>{
 const b=blueprint(),entity=b.entities[0];
 const model=modelRecordToArtifact({id:'glb-1',name:'Armored van',url:'local://glb-1',author:'User',license:'User-authored'},{entityId:entity.id,blueprint:b,bounds:{min:{x:-1,y:-2,z:0},max:{x:1,y:2,z:3}}});
 assert.equal(model.payload.assetId,'glb-1');
 assert.ok(model.dependencies.includes(entity.id));
});
test('modeler adapter rejects arbitrary placement and missing bounds',()=>{
 const b=blueprint();
 assert.throws(()=>modelRecordToArtifact({id:'a',name:'Asset'},{entityId:'missing',blueprint:b,bounds:{min:{x:0,y:0,z:0},max:{x:1,y:1,z:1}}}),/existing Blueprint entity/);
 assert.throws(()=>modelRecordToArtifact({id:'a',name:'Asset'},{entityId:b.entities[0].id,blueprint:b}),/finite ordered XYZ/);
});


test('saved shared PBR material becomes a versioned scene artifact with every paint layer and mask retained',()=>{
 const record={id:'wet-ground',name:'Wet ground',version:3,metadata:{width:512,height:512,roughness:.25,metallic:.05},textureDataUrl:'data:image/png;base64,BASE',ormTextureDataUrl:'data:image/png;base64,ORM',layers:[{id:'base',name:'Base',textureDataUrl:'data:image/png;base64,BASE',locked:true},{id:'paint-1',name:'Mud',textureDataUrl:'data:image/png;base64,MUD',maskTextureDataUrl:'data:image/png;base64,MASK',opacity:.8}],createdAt:'2026-12-06T00:00:00Z',updatedAt:'2026-12-06T01:00:00Z'};
 const artifact=materialRecordToArtifact(record,{sourceIds:['material-source'],dependencies:['terrain']});
 assert.equal(artifact.kind,'material');
 assert.equal(artifact.payload.libraryVersion,3);
 assert.equal(artifact.metrics.textureWidth,512);
 assert.equal(artifact.metrics.layerCount,2);
 assert.equal(artifact.payload.layers[1].maskTextureDataUrl,'data:image/png;base64,MASK');
 assert.deepEqual(artifact.sourceIds,['material-source']);
 assert.deepEqual(artifact.dependencies,['terrain']);
 assert.equal(artifact.validation.passed,false,'visual QA is not inferred from a saved texture');
});
test('material artifact refuses missing base textures and incomplete layer images',()=>{
 assert.throws(()=>materialRecordToArtifact({id:'x',name:'X',layers:[]}),/base texture/);
 assert.throws(()=>materialRecordToArtifact({id:'x',name:'X',textureDataUrl:'data:image/png;base64,A',layers:[{textureDataUrl:'broken'}]}),/paint layer/);
});


test('model artifacts embed authored GLB bytes and refuse runtime readiness without them',()=>{
 const b=blueprint(),entity=b.entities[0],bounds={min:{x:-1,y:-2,z:0},max:{x:1,y:2,z:3}};
 const embedded=modelRecordToArtifact({id:'glb-bytes',name:'Authored mesh',binaryBase64:'R0xGQg==',mimeType:'model/gltf-binary',byteLength:4,validation:{passed:true,issues:[]}},{entityId:entity.id,blueprint:b,bounds});
 assert.equal(embedded.payload.binaryBase64,'R0xGQg==');
 assert.equal(embedded.payload.category,'other');
 assert.equal(embedded.payload.byteLength,4);
 assert.equal(embedded.validation.passed,true);
 const missing=modelRecordToArtifact({id:'glb-missing',name:'Missing binary',validation:{passed:true,issues:[]}},{entityId:entity.id,blueprint:b,bounds});
 assert.equal(missing.payload.binaryBase64,null);
 assert.equal(missing.validation.passed,false);
 assert.match(missing.validation.issues.join(' '),/runtime-binary-missing/);
});

test('natural model artifacts preserve category, generator metadata and Blueprint provenance across author handoff',()=>{
 const b=blueprint(),entity=b.entities[0],bounds={min:{x:-1,y:-.2,z:-1},max:{x:1,y:1.4,z:1}};
 const record={id:'authored-grass-01',name:'Curved grass tuft',binaryBase64:'R0xGQg==',mimeType:'model/gltf-binary',byteLength:4,metadata:{category:'grass',worldForgeNaturalAssetVersion:1,seed:71,source:'curved-cupped-ribbon-blades',author:'WorldForge Reference Modeler',license:'User-authored'},validation:{passed:true,issues:[]}};
 const artifact=modelRecordToArtifact(record,{entityId:entity.id,blueprint:b,bounds,sourceIds:['drawing-source','natural-authoring-session']});
 assert.equal(artifact.payload.category,'grass');
 assert.deepEqual(artifact.payload.assetMetadata,record.metadata);
 assert.equal(artifact.payload.author,'WorldForge Reference Modeler');
 assert.equal(artifact.payload.license,'User-authored');
 assert.deepEqual(artifact.sourceIds,['drawing-source','natural-authoring-session']);
 assert.deepEqual(artifact.dependencies,[entity.id]);
 assert.equal(artifact.payload.binaryBase64,'R0xGQg==');
});
