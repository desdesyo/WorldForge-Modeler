import { createWorldForgeArtifact, validateWorldForgeArtifactSet } from './worldforge-artifact-contracts.mjs';
import { validateWorldForgeBlueprint } from './worldforge-blueprint.mjs';

const finite=Number.isFinite,clone=value=>JSON.parse(JSON.stringify(value));
const boundsFromPoints=(points,{minZ=0,maxZ=0,padX=0,padY=0}={})=>{
 if(!points.length||points.some(p=>!finite(p.x)||!finite(p.y)))throw new TypeError('Artifact bounds require finite author-space points.');
 return {min:{x:Math.min(...points.map(p=>p.x))-padX,y:Math.min(...points.map(p=>p.y))-padY,z:minZ},max:{x:Math.max(...points.map(p=>p.x))+padX,y:Math.max(...points.map(p=>p.y))+padY,z:maxZ}};
};

/** Adapts existing author outputs into stable artifact contracts; it does not regenerate their geometry. */
export function cartographyPlanToArtifacts(plan,blueprint){
 validateWorldForgeBlueprint(blueprint);
 if(!plan?.brief?.dimensions||!plan.terrain)throw new TypeError('Cartography plan with dimensions and terrain is required.');
 const sourceId='generated-cartography-plan';
 if(!blueprint.sources.some(source=>source.id===sourceId))throw new Error('Blueprint lacks the cartography proposal provenance source.');
 const terrainBounds=blueprint.bounds||{min:{x:-plan.brief.dimensions.width/2,y:-plan.brief.dimensions.depth/2,z:plan.terrain.minHeight??0},max:{x:plan.brief.dimensions.width/2,y:plan.brief.dimensions.depth/2,z:plan.terrain.maxHeight??0}};
 const artifacts=[createWorldForgeArtifact({
  id:'cartography-terrain',kind:'terrain',name:'Cartography terrain',
  sourceIds:[sourceId],bounds:terrainBounds,
  metrics:{segmentsX:plan.terrain.segmentsX,segmentsZ:plan.terrain.segmentsZ,sampleCount:plan.terrain.heights?.length||0},
  validation:{passed:plan.qa?.passed===true,issues:(plan.qa?.issues||[]).map(item=>item.message||String(item))},
  payload:{minHeight:plan.terrain.minHeight,maxHeight:plan.terrain.maxHeight,heights:plan.terrain.heights?Array.from(plan.terrain.heights):[],features:clone(plan.terrain.features||[])}
 })];
 const addLinear=(id,kind,name,points,low,high,padX,padY,payload)=>{
  if(!points?.length)return;
  const artifact=createWorldForgeArtifact({id,kind,name,sourceIds:[sourceId],bounds:boundsFromPoints(points,{minZ:low,maxZ:high,padX,padY}),metrics:{controlPointCount:points.length},validation:{passed:plan.qa?.passed===true,issues:[]},payload:clone(payload)});
  artifacts.push(artifact);
 };
 const bridge=plan.bridge;
 if(bridge?.start&&bridge?.end)addLinear('cartography-bridge','structure','Cartography bridge',[{x:bridge.start.x,y:bridge.start.z},{x:bridge.end.x,y:bridge.end.z}],bridge.layout?.deckY??0,(bridge.layout?.deckY??0)+(bridge.layout?.railHeight??1),Math.max(0,bridge.layout?.width??0)/2,Math.max(0,bridge.layout?.width??0)/2,{start:clone(bridge.start),end:clone(bridge.end),layout:clone(bridge.layout||{})});
 const collector=plan.collector;
 if(collector?.entry&&collector?.exit)addLinear('cartography-collector','structure','Cartography collector',[{x:collector.entry.x,y:collector.entry.z},{x:collector.exit.x,y:collector.exit.z}],collector.floorY??0,(collector.floorY??0)+(collector.clearHeight??0),Math.max(0,collector.clearWidth??0)/2,Math.max(0,collector.clearWidth??0)/2,{entry:clone(collector.entry),exit:clone(collector.exit),clearWidth:collector.clearWidth,clearHeight:collector.clearHeight,floorY:collector.floorY??0,wallThickness:collector.wallThickness??.32});
 const next=clone(blueprint);
 const anchorFor=(kind,id)=>next.entities.find(entity=>entity.kind===kind&&!entity.artifactId);
 for(const [kind,id] of [['bridge-start','cartography-bridge'],['collector-entry','cartography-collector']]){
  const entity=anchorFor(kind,id);if(entity)entity.artifactId=id;
 }
 validateWorldForgeArtifactSet(artifacts,{blueprint});
 return {blueprint:next,artifacts};
}

export function modelRecordToArtifact(record,{entityId,blueprint,bounds,sourceIds=[]}={}){
 validateWorldForgeBlueprint(blueprint);
 if(!record||typeof record.id!=='string'||!record.id||typeof record.name!=='string'||!record.name)throw new TypeError('A named model record is required.');
 if(!blueprint.entities.some(entity=>entity.id===entityId))throw new Error('Model artifact must bind to an existing Blueprint entity.');
 const sourceRefs=sourceIds.length?sourceIds:blueprint.entities.find(entity=>entity.id===entityId).parameterSources?.position||[];
 const artifact=createWorldForgeArtifact({
  id:'model-'+record.id,kind:'model',name:record.name,sourceIds:sourceRefs,dependencies:[entityId],bounds,
  metrics:record.metrics||{},validation:record.validation?.passed===true&&typeof record.binaryBase64==='string'&&record.binaryBase64.length?record.validation:{passed:false,issues:[...(record.validation?.issues||[]),'runtime-binary-missing-or-unverified']},
  payload:{assetId:record.id,category:record.category||record.metadata?.category||'other',assetMetadata:clone(record.metadata||{}),url:record.url||null,binaryBase64:typeof record.binaryBase64==='string'&&record.binaryBase64.length?record.binaryBase64:null,mimeType:record.mimeType||'model/gltf-binary',byteLength:Number.isFinite(record.byteLength)?record.byteLength:null,author:record.author||record.metadata?.author||null,license:record.license||record.metadata?.license||null}
 });
 return artifact;
}


/** Converts a saved shared-library PBR material into a versioned scene artifact without dropping paint layers. */
export function materialRecordToArtifact(record,{sourceIds=[],dependencies=[],validation=null}={}){
 if(!record||typeof record.id!=='string'||!record.id.trim()||typeof record.name!=='string'||!record.name.trim())throw new TypeError('A saved material library record with id and name is required.');
 if(typeof record.textureDataUrl!=='string'||!record.textureDataUrl.startsWith('data:image/'))throw new TypeError('Material artifact requires its authored base texture.');
 if(record.ormTextureDataUrl!=null&&(typeof record.ormTextureDataUrl!=='string'||!record.ormTextureDataUrl.startsWith('data:image/')))throw new TypeError('Material artifact ORM map must be an image data URL.');
 if(!Array.isArray(record.layers)||!Array.isArray(sourceIds)||!Array.isArray(dependencies))throw new TypeError('Material layers, provenance and dependencies must be arrays.');
 for(const layer of record.layers){
  if(!layer||typeof layer.textureDataUrl!=='string'||!layer.textureDataUrl.startsWith('data:image/'))throw new TypeError('Every material paint layer must retain its texture data.');
  if(layer.maskTextureDataUrl!=null&&(typeof layer.maskTextureDataUrl!=='string'||!layer.maskTextureDataUrl.startsWith('data:image/')))throw new TypeError('Material paint layer mask must be an image data URL.');
 }
 const metadata=clone(record.metadata||{});
 const width=Number(metadata.width)||0,height=Number(metadata.height)||0;
 return createWorldForgeArtifact({
  id:'material-'+record.id,kind:'material',name:record.name,sourceIds,dependencies,
  bounds:{min:{x:0,y:0,z:0},max:{x:0,y:0,z:0}},
  metrics:{textureWidth:width,textureHeight:height,layerCount:record.layers.length,hasOrmMap:!!record.ormTextureDataUrl},
  validation:validation||{passed:false,issues:['material-visual-qa-not-run']},
  payload:{libraryRecordId:record.id,libraryVersion:Number.isInteger(record.version)&&record.version>0?record.version:1,metadata,textureDataUrl:record.textureDataUrl,ormTextureDataUrl:record.ormTextureDataUrl||null,layers:clone(record.layers),createdAt:record.createdAt||null,updatedAt:record.updatedAt||null}
 });
}
