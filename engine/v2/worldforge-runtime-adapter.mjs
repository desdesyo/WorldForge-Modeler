import { getBlueprintBuildReadiness, authorToWorldPosition, worldToAuthorPosition, validateWorldForgeBlueprint } from './worldforge-blueprint.mjs';
import { validateAssembledWorldForgeScene } from './worldforge-scene-assembler.mjs';
import { validateWorldForgeArtifactSet } from './worldforge-artifact-contracts.mjs';
import { createHeightfieldTerrain, createPBRMaterial } from './worldforge-pipeline.mjs';
import { buildArchCollectorGeometry, createArchCollectorMesh, createBridgeMeshes } from './worldforge-cartography.mjs';
import { base64ToBlob } from './worldforge-project-assets.mjs';

export const WORLDFORGE_RUNTIME_PACKAGE_FORMAT='solo-worldforge-runtime-package';
export const WORLDFORGE_RUNTIME_PACKAGE_VERSION=1;

/** The only boundary that converts canonical author XYZ placements to Babylon world XYZ. */
export function createWorldForgeRuntimePackage(scene,{target='babylonjs',includeBlueprint=true}={}) {
  validateAssembledWorldForgeScene(scene);
  const readiness=getBlueprintBuildReadiness(scene.blueprint);
  if(!readiness.ready)throw new Error('Runtime export blocked: '+readiness.reason);
  const unvalidated=scene.artifacts.filter(artifact=>artifact.validation?.passed!==true);
  if(unvalidated.length)throw new Error('Runtime export blocked: artifacts have not passed QA: '+unvalidated.map(artifact=>artifact.id+' ('+(artifact.validation?.issues||[]).join('; ')+')').join(' | '));
  const missingModelBytes=scene.artifacts.filter(artifact=>artifact.kind==='model'&&(!artifact.payload?.binaryBase64||!Number.isFinite(artifact.payload?.byteLength)||artifact.payload.byteLength<=0));
  if(missingModelBytes.length)throw new Error('Runtime export blocked: model artifacts must embed their GLB bytes: '+missingModelBytes.map(artifact=>artifact.id).join(', '));
  const entities=scene.placements.map(placement=>({
    entityId:placement.entityId,kind:placement.kind,
    position:authorToWorldPosition(scene.blueprint,placement.position),
    artifactId:placement.artifactId,properties:placement.properties,
    parameterSources:placement.parameterSources
  }));
  const restored=entities.map(item=>worldToAuthorPosition(scene.blueprint,item.position));
  for(let i=0;i<restored.length;i++)for(const axis of ['x','y','z'])if(Math.abs(restored[i][axis]-scene.placements[i].position[axis])>1e-9)throw new Error('Runtime coordinate round-trip failed for '+scene.placements[i].entityId);
  return {
    format:WORLDFORGE_RUNTIME_PACKAGE_FORMAT,version:WORLDFORGE_RUNTIME_PACKAGE_VERSION,target,
    sourceScene:{format:scene.format,version:scene.version,blueprintId:scene.blueprintId},
    coordinateSystem:'babylon-world-xyz',entities,artifacts:scene.artifacts,
    blueprint:includeBlueprint?scene.blueprint:undefined,
    qa:{blueprintReady:true,coordinateRoundTripPassed:true,entityCount:entities.length,artifactCount:scene.artifacts.length}
  };
}


/** Instantiate a validated full RuntimePackage in Babylon.js. No artifact is silently skipped in strict mode. */
export async function instantiateWorldForgeRuntimePackage(BABYLON,scene,pkg,{strict=true}={}){
 validateWorldForgeRuntimePackage(pkg);
 if(!BABYLON?.Mesh||!BABYLON?.VertexData||!BABYLON?.PBRMaterial)throw new Error('Babylon.js mesh, vertex-data and PBR support are required.');
 const materials=new Map(),roots=[],meshes=[],unsupported=[],placementByArtifact=new Map();
 for(const entity of pkg.entities)if(entity.artifactId){const list=placementByArtifact.get(entity.artifactId)||[];list.push(entity);placementByArtifact.set(entity.artifactId,list);}
 for(const artifact of pkg.artifacts.filter(item=>item.kind==='material')){
  const meta=artifact.payload.metadata||{};
  const material=createPBRMaterial(BABYLON,scene,{name:artifact.name,albedo:Array.isArray(meta.albedo)?meta.albedo:[.42,.42,.42],metallic:Number(meta.metallic)||0,roughness:Number.isFinite(Number(meta.roughness))?Number(meta.roughness):.85,albedoTexture:artifact.payload.textureDataUrl,metallicTexture:artifact.payload.ormTextureDataUrl||null,tiling:Array.isArray(meta.tiling)?meta.tiling:[1,1]});
  if(artifact.payload.ormTextureDataUrl){material.useRoughnessFromMetallicTextureGreen=true;material.useMetallnessFromMetallicTextureBlue=true;material.useAmbientOcclusionFromMetallicTextureRed=true;}
  material.metadata={...(material.metadata||{}),worldForgeMaterialArtifactId:artifact.id,worldForgeLibraryRecordId:artifact.payload.libraryRecordId,worldForgeLibraryVersion:artifact.payload.libraryVersion,worldForgeMaterialLayers:artifact.payload.layers||[]};
  materials.set(artifact.id,material);
 }
 for(const artifact of pkg.artifacts){
  if(artifact.kind==='material')continue;
  if(artifact.kind==='terrain'){
   const {segmentsX,segmentsZ}=artifact.metrics,{heights,minHeight,maxHeight}=artifact.payload,bounds=artifact.bounds;
   if(!Number.isInteger(segmentsX)||!Number.isInteger(segmentsZ)||segmentsX<1||segmentsZ<1||!Array.isArray(heights)||heights.length!==(segmentsX+1)*(segmentsZ+1))throw new Error('Terrain artifact has incomplete heightfield data: '+artifact.id);
   const width=bounds.max.x-bounds.min.x,depth=bounds.max.y-bounds.min.y;
   if(width<=0||depth<=0)throw new Error('Terrain artifact has invalid author bounds: '+artifact.id);
   const built=createHeightfieldTerrain(BABYLON,scene,{name:artifact.name,width,depth,segmentsX,segmentsZ,heights,minHeight:Number(minHeight??bounds.min.z),maxHeight:Number(maxHeight??bounds.max.z)});
   built.mesh.position.set((bounds.min.x+bounds.max.x)/2,0,(bounds.min.y+bounds.max.y)/2);
   built.mesh.material=materials.get(artifact.payload.materialId)||createPBRMaterial(BABYLON,scene,{name:artifact.name+' material',albedo:[.34,.37,.32],roughness:.94});
   built.mesh.metadata={...(built.mesh.metadata||{}),worldForgeArtifactId:artifact.id,worldForgeAuthorBounds:bounds};
   roots.push(built.mesh);meshes.push(built.mesh);continue;
  }
  if(artifact.kind==='structure'&&artifact.id==='cartography-bridge'){
   const layout=artifact.payload.layout;
   if(!layout||!Array.isArray(layout.beams)||!layout.beams.length)throw new Error('Bridge artifact is missing its authored beam layout.');
   const built=createBridgeMeshes(BABYLON,scene,layout,{deckMaterial:createPBRMaterial(BABYLON,scene,{name:'WorldForge bridge deck',albedo:[.34,.36,.35],roughness:.94}),steelMaterial:createPBRMaterial(BABYLON,scene,{name:'WorldForge bridge steel',albedo:[.2,.23,.24],metallic:.72,roughness:.48}),concreteMaterial:createPBRMaterial(BABYLON,scene,{name:'WorldForge bridge concrete',albedo:[.42,.43,.4],roughness:.92})});
   roots.push(built.root);meshes.push(...built.meshes);continue;
  }
  if(artifact.kind==='structure'&&artifact.id==='cartography-collector'){
   const p=artifact.payload;
   if(!p.entry||!p.exit||!Number.isFinite(p.clearWidth)||!Number.isFinite(p.clearHeight))throw new Error('Collector artifact is missing its passage dimensions.');
   const geometry=buildArchCollectorGeometry({start:p.entry,end:p.exit,centerY:Number(p.floorY)||0,innerRadius:p.clearWidth/2,wallThickness:Number(p.wallThickness)||.32});
   const material=createPBRMaterial(BABYLON,scene,{name:'WorldForge collector concrete',albedo:[.39,.41,.4],roughness:.94});
   const built=createArchCollectorMesh(BABYLON,scene,geometry,material);
   built.root.metadata={...(built.root.metadata||{}),worldForgeArtifactId:artifact.id};
   roots.push(built.root);meshes.push(...built.meshes);continue;
  }
  if(artifact.kind==='model'){
   const placements=placementByArtifact.get(artifact.id)||[];
   if(placements.length!==1)throw new Error('Model artifact must have exactly one Blueprint placement: '+artifact.id);
   if(!BABYLON.SceneLoader?.ImportMeshAsync)throw new Error('Babylon glTF SceneLoader is unavailable.');
   const blob=base64ToBlob(artifact.payload.binaryBase64,artifact.payload.mimeType||'model/gltf-binary'),url=URL.createObjectURL(blob);
   let imported;
   try{imported=await BABYLON.SceneLoader.ImportMeshAsync(null,'',url,scene,undefined,'.glb');}finally{URL.revokeObjectURL(url);}
   const importedNodes=[...(imported.transformNodes||[]),...(imported.meshes||[])].filter(Boolean),nodeSet=new Set(importedNodes);
   if(!importedNodes.some(node=>node.getTotalVertices?.()>0))throw new Error('Embedded model artifact contains no renderable geometry: '+artifact.id);
   const root=new BABYLON.TransformNode('WorldForge runtime '+artifact.name,scene);
   for(const node of importedNodes)if(!node.parent||!nodeSet.has(node.parent))node.parent=root;
   const position=placements[0].position;root.position.set(position.x,position.y,position.z);
   root.metadata={...(root.metadata||{}),worldForgeArtifactId:artifact.id,worldForgeAssetId:artifact.payload.assetId};
   roots.push(root);meshes.push(...importedNodes.filter(node=>node.getTotalVertices?.()>0));continue;
  }
  unsupported.push({id:artifact.id,kind:artifact.kind});
 }
 if(strict&&unsupported.length)throw new Error('Runtime package contains unsupported artifact types: '+unsupported.map(item=>item.id+':'+item.kind).join(', '));
 return {roots,meshes,materials,unsupported,qa:{complete:unsupported.length===0,artifactsLoaded:pkg.artifacts.length-unsupported.length,artifactCount:pkg.artifacts.length,entityCount:pkg.entities.length,meshCount:meshes.length,embeddedModelBytes:pkg.artifacts.filter(item=>item.kind==='model').reduce((sum,item)=>sum+(item.payload.byteLength||0),0)}};
}

export function validateWorldForgeRuntimePackage(pkg) {
  if(!pkg||pkg.format!==WORLDFORGE_RUNTIME_PACKAGE_FORMAT||pkg.version!==WORLDFORGE_RUNTIME_PACKAGE_VERSION||pkg.coordinateSystem!=='babylon-world-xyz'||!Array.isArray(pkg.entities)||!Array.isArray(pkg.artifacts)||pkg.qa?.blueprintReady!==true||pkg.qa?.coordinateRoundTripPassed!==true)throw new TypeError('Invalid WorldForge runtime package.');
  if(pkg.blueprint)validateWorldForgeBlueprint(pkg.blueprint);
  validateWorldForgeArtifactSet(pkg.artifacts,pkg.blueprint?{blueprint:pkg.blueprint}:{});
  for(const artifact of pkg.artifacts){if(artifact?.validation?.passed!==true)throw new TypeError('Runtime package contains an artifact without passing QA: '+(artifact?.id||'unknown'));}
  for(const artifact of pkg.artifacts){if(artifact?.kind==='model'&&(!artifact.payload?.binaryBase64||!Number.isFinite(artifact.payload?.byteLength)||artifact.payload.byteLength<=0))throw new TypeError('Runtime package model artifact is missing embedded GLB bytes: '+(artifact?.id||'unknown'));}
  for(const entity of pkg.entities)if(!entity.position||!['x','y','z'].every(k=>Number.isFinite(entity.position[k])))throw new TypeError('Runtime entity has invalid Babylon coordinates.');
  return pkg;
}
