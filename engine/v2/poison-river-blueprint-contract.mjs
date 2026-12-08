/** Shared source-of-truth policy for Poison River cartography references. */
const isPoisonRiver=brief=>brief?.mapId==='poison-river'||brief?.id==='poison-river'||/poison\\s*river/i.test(String(brief?.name||''));
export function validatePoisonRiverBlueprint(brief,blueprint){
 if(!isPoisonRiver(brief))return{required:false,valid:true,reason:null};
 if(!blueprint||blueprint.source!=='user-drawing'||blueprint.priority!=='highest'||blueprint.approvedByUser!==true||!Array.isArray(blueprint.references)||!blueprint.references.length)return{required:true,valid:false,reason:'user-blueprint-required'};
 const references=blueprint.references.filter(ref=>ref&&typeof ref.id==='string'&&ref.id.trim()&&typeof ref.name==='string'&&ref.name.trim()&&/^image\\/(png|jpeg|webp)$/i.test(String(ref.mediaType||''))&&typeof ref.role==='string');
 const hasLayout=references.some(ref=>['overall-layout','top-down-layout','layout'].includes(ref.role));
 if(!hasLayout)return{required:true,valid:false,reason:'user-layout-drawing-required'};
 return{required:true,valid:true,reason:null,referenceCount:references.length,layoutReferenceCount:references.filter(ref=>['overall-layout','top-down-layout','layout'].includes(ref.role)).length};
}

/** Verify the reference IDs resolve to actual user-uploaded image Blobs in IndexedDB. */
export function validateStoredPoisonRiverBlueprint(blueprint,storedRecords){
 if(!blueprint||!Array.isArray(blueprint.references)||!Array.isArray(storedRecords))return{valid:false,reason:'user-blueprint-storage-missing'};
 for(const ref of blueprint.references){
  const stored=storedRecords.find(record=>record?.id===ref.id&&record.kind==='user-blueprint'&&record.source==='user-drawing'&&record.priority==='highest'&&record.approvedByUser===true&&record.name===ref.name&&record.format===ref.mediaType&&record.role===ref.role&&typeof Blob!=='undefined'&&record.blob instanceof Blob&&record.blob.size>100);
  if(!stored)return{valid:false,reason:'user-blueprint-reference-not-found',referenceId:ref.id};
 }
 return{valid:true,reason:null,referenceCount:blueprint.references.length};
}
