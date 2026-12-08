import { validatePoisonRiverBlueprint, validateStoredPoisonRiverBlueprint } from './poison-river-blueprint-contract.mjs';
// Shared, quota-free handoff between the WorldForge reference modeler and map cartographer.
// GLB bytes stay in IndexedDB; BroadcastChannel only signals that a new asset is ready.
const DB_NAME='solo-worldforge-bridge', STORE='generated-assets', CHANNEL='solo-worldforge-assets';
function openDB(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'})};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
export async function publishGeneratedAsset({blob,name='Generated asset',metadata={}}){
 if(!(blob instanceof Blob)||blob.size<20)throw new TypeError('A non-empty GLB Blob is required.');
 const id='wf-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const record={id,name:String(name),blob,metadata,savedAt:Date.now(),format:'model/gltf-binary'};
 const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});db.close();
 try{const channel=new BroadcastChannel(CHANNEL);channel.postMessage({type:'asset-ready',id});channel.close()}catch{}
 return {id,name:record.name,byteLength:blob.size};
}
export async function getLatestGeneratedAsset(){
 const db=await openDB();const records=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).getAll();request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error)});db.close();
 records.sort((a,b)=>(b.savedAt||b.createdAt||0)-(a.savedAt||a.createdAt||0));return records.find(record=>record.kind!=='cartography-plan'&&record.blob instanceof Blob&&!record.consumedAt)||null;
}
export async function getGeneratedAssetById(id){
 if(typeof id!=='string'||!id)throw new TypeError('A generated asset ID is required.');
 const db=await openDB();const record=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).get(id);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error)});db.close();return record;
}
export async function markGeneratedAssetConsumed(id){
 if(typeof id!=='string'||!id)throw new TypeError('A generated asset ID is required.');
 const db=await openDB();let consumed=false;
 await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),request=store.get(id);request.onsuccess=()=>{const record=request.result;if(record){record.consumedAt=Date.now();store.put(record);consumed=true}};request.onerror=()=>reject(request.error);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
 db.close();return consumed;
}
export function subscribeGeneratedAssets(callback){
 if(typeof callback!=='function')throw new TypeError('A callback is required.');
 if(typeof BroadcastChannel==='undefined')return()=>{};
 const channel=new BroadcastChannel(CHANNEL);channel.onmessage=event=>{if(event.data?.type==='asset-ready'&&typeof event.data.id==='string')callback(event.data.id)};
 return()=>channel.close();
}


/** Store the latest independently-QA'd cartography navigation manifest for the game runtime. */
export async function publishUserBlueprintReference({blob,name='User map drawing',role='overall-layout'}={}){
 if(!(blob instanceof Blob)||blob.size<=100||!/^image\/(png|jpeg|webp)$/i.test(blob.type))throw new TypeError('A real PNG/JPEG/WebP user drawing is required.');
 if(!['overall-layout','top-down-layout','layout','subzone','terrain','crossing','objective'].includes(role))throw new TypeError('Unsupported Poison River blueprint role.');
 const id='user-blueprint-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const record={id,kind:'user-blueprint',source:'user-drawing',priority:'highest',approvedByUser:true,name:String(name),role,blob,format:blob.type,mediaType:blob.type,savedAt:Date.now()};
 const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});db.close();
 try{const channel=new BroadcastChannel(CHANNEL);channel.postMessage({type:'blueprint-ready',id,role});channel.close()}catch{}
 return{id,name:record.name,mediaType:record.mediaType,role,priority:'highest'};
}
export async function getLatestUserBlueprintReferences(){
 const db=await openDB();const records=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).getAll();request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error)});db.close();
 return records.filter(record=>record.kind==='user-blueprint'&&record.source==='user-drawing'&&record.priority==='highest'&&record.approvedByUser===true&&record.blob instanceof Blob).sort((a,b)=>b.savedAt-a.savedAt).map(record=>({id:record.id,name:record.name,mediaType:record.mediaType,role:record.role,blob:record.blob,savedAt:record.savedAt}));
}

export async function publishCartographyPlan(plan){
 if(!plan||plan.schemaVersion!==1||!plan.navigation||!(Array.isArray(plan.navigation.walkable)||ArrayBuffer.isView(plan.navigation.walkable))||!plan.qa?.passed)throw new TypeError('Only a QA-passed autonomous cartography plan can be published.');
 const blueprintCheck=validatePoisonRiverBlueprint(plan.brief,plan.blueprint);
 if(!blueprintCheck.valid)throw new TypeError('Poison River cartography cannot be published without the user\'s approved highest-priority layout drawing: '+blueprintCheck.reason+'.');
 if(blueprintCheck.required){
  const db=await openDB();
  const stored=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).getAll();request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error)});
  db.close();
  const storedCheck=validateStoredPoisonRiverBlueprint(plan.blueprint,stored);
  if(!storedCheck.valid)throw new TypeError('Poison River drawing reference is not a stored user-uploaded image: '+storedCheck.reason+'.');
 }
 const nav=plan.navigation;
 if(nav.walkable.length!==nav.width*nav.height||!Number.isFinite(nav.minX)||!Number.isFinite(nav.maxX)||!Number.isFinite(nav.minZ)||!Number.isFinite(nav.maxZ)||!Number.isFinite(nav.cellSize))throw new TypeError('Cartography navigation manifest is malformed.');
 const id='nav-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const record={id,kind:'cartography-plan',schemaVersion:1,name:plan.brief?.name||'WorldForge map',brief:plan.brief,blueprint:plan.blueprint?{source:plan.blueprint.source,priority:plan.blueprint.priority,approvedByUser:plan.blueprint.approvedByUser,references:plan.blueprint.references.map(ref=>({id:ref.id,name:ref.name,mediaType:ref.mediaType,role:ref.role}))}:null,qa:{passed:true,issues:plan.qa.issues||[]},navigation:{minX:nav.minX,minZ:nav.minZ,maxX:nav.maxX,maxZ:nav.maxZ,width:nav.width,height:nav.height,cellSize:nav.cellSize,walkable:Array.from(nav.walkable),jumpLinks:Array.isArray(nav.jumpLinks)?nav.jumpLinks:[]},routes:plan.routes||{},assetSlots:plan.assetSlots||[],createdAt:Date.now()};
 const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});db.close();
 try{const channel=new BroadcastChannel(CHANNEL);channel.postMessage({type:'cartography-ready',id});channel.close()}catch{}
 return {id,name:record.name,navCells:nav.width*nav.height};
}
export async function getLatestCartographyPlan(){
 const db=await openDB();const records=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).getAll();request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error)});db.close();
 return records.filter(record=>record.kind==='cartography-plan'&&record.schemaVersion===1).sort((a,b)=>b.createdAt-a.createdAt)[0]||null;
}


/** Attach QA-approved authored GLB placements to the latest published cartography plan. */
export async function publishCartographyAssetPlacement({assetId,name,placements,slotIds=[]}={}){
 if(typeof assetId!=='string'||!assetId||!Array.isArray(placements)||!placements.length)throw new TypeError('A GLB asset ID and at least one placement are required.');
 if(placements.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw new TypeError('Cartography asset placement contains invalid coordinates.');
 const db=await openDB();
 const result=await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),request=store.getAll();let saved=false;
  request.onsuccess=()=>{
   const record=(request.result||[]).filter(item=>item.kind==='cartography-plan'&&item.schemaVersion===1).sort((a,b)=>b.createdAt-a.createdAt)[0];
   if(!record||record.qa?.passed!==true)return;
   record.placedAssets=Array.isArray(record.placedAssets)?record.placedAssets:[];
   const existing=record.placedAssets.find(item=>item.assetId===assetId);
   const entry={assetId,name:String(name||assetId),placements:placements.map(p=>({x:p.x,y:p.y,z:p.z,rotationY:Number(p.rotationY)||0,scale:p.scale??1,slotId:p.slotId||null})),slotIds:[...new Set(slotIds.filter(x=>typeof x==='string'))]};
   if(existing)Object.assign(existing,entry);else record.placedAssets.push(entry);
   store.put(record);saved=true;
  };
  request.onerror=()=>reject(request.error);tx.oncomplete=()=>resolve(saved);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
 db.close();return {saved:result,assetId,placements:placements.length};
}
