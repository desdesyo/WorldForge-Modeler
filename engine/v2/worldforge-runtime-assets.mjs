// Runtime importer for authored WorldForge GLBs attached to a QA-passed cartography manifest.
export async function importWorldForgePlacedAssets(B,scene,manifest,getAssetById){
 if(!manifest||manifest.kind!=='cartography-plan'||manifest.qa?.passed!==true||!Array.isArray(manifest.placedAssets))return {loaded:0,placements:0,skipped:0};
 let loaded=0,placements=0,skipped=0;
 for(const entry of manifest.placedAssets){
  if(!entry?.assetId||!Array.isArray(entry.placements)||!entry.placements.length){skipped++;continue;}
  const record=await getAssetById(entry.assetId);
  if(!record?.blob||record.format!=='model/gltf-binary'){skipped++;continue;}
  const url=URL.createObjectURL(record.blob);
  let imported;
  try{imported=await B.SceneLoader.ImportMeshAsync(null,'',url,scene,undefined,'.glb');}
  finally{URL.revokeObjectURL(url);}
  const nodes=[...(imported.transformNodes||[]),...(imported.meshes||[])].filter(Boolean);
  const renderable=(imported.meshes||[]).filter(mesh=>mesh?.getTotalVertices?.()>0);
  if(!renderable.length){for(const node of nodes)node.dispose?.(false,true);skipped++;continue;}
  const root=new B.TransformNode('WorldForge runtime asset '+entry.assetId,scene);
  for(const node of nodes){
   if(!node.parent||!nodes.includes(node.parent))node.parent=root;
   node.checkCollisions=false;node.isPickable=false;
   node.metadata={...(node.metadata||{}),worldForgeRuntimeAsset:entry.assetId};
  }
  const applyPlacement=(target,placement,index)=>{
   target.name='WorldForge runtime '+entry.name+' '+index;
   target.position.set(placement.x,placement.y,placement.z);
   target.rotation.y=Number(placement.rotationY)||0;
   const scale=placement.scale??1;
   if(Array.isArray(scale))target.scaling.set(scale[0]??1,scale[1]??1,scale[2]??1);
   else target.scaling.set(scale,scale,scale);
   target.metadata={...(target.metadata||{}),worldForgeRuntimeAsset:entry.assetId,worldForgeSlot:placement.slotId||null,worldForgeAuthored:true};
  };
  applyPlacement(root,entry.placements[0],0);
  for(let i=1;i<entry.placements.length;i++){
   const clone=root.clone('WorldForge runtime '+entry.name+' '+i,null,false);
   if(!clone){skipped++;continue;}
   applyPlacement(clone,entry.placements[i],i);
   for(const mesh of clone.getChildMeshes?.(false)||[]){mesh.checkCollisions=false;mesh.isPickable=false;mesh.metadata={...(mesh.metadata||{}),worldForgeRuntimeAsset:entry.assetId};}
   placements++;
  }
  loaded++;placements++;
 }
 return {loaded,placements,skipped};
}
