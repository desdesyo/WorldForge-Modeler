// Reference-driven, command-only authoring plan with append-only stage receipts.
export const WORLD_FORGE_AUTHORING_PLAN_VERSION="1.0.0";
export const WORLD_FORGE_AUTHORING_STAGES=Object.freeze([
 {id:"references",label:"Референсы и происхождение",kind:"human"},
 {id:"blockout",label:"Blockout и пропорции",kind:"geometry"},
 {id:"primary-forms",label:"Основные формы",kind:"geometry"},
 {id:"details",label:"Детали и материалы",kind:"geometry"},
 {id:"technical-review",label:"Техническая проверка",kind:"audit"},
 {id:"visual-review",label:"Визуальная приёмка",kind:"human"}
]);
const plain=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const clean=(v,label,max=160)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw new TypeError(label+" must be a non-empty string up to "+max+" characters.");return v.trim();};
export function fingerprintAuthoringGeometry(meshes){
 if(!Array.isArray(meshes)||!meshes.length)throw new TypeError("At least one visible mesh is required.");
 let a=0x811c9dc5,b=0x9e3779b9,vertices=0,triangles=0;
 const feed=value=>{const s=String(value);for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^(c+i),0x85ebca6b);}};
 for(const mesh of [...meshes].sort((x,y)=>String(x.name).localeCompare(String(y.name)))){
  if(!mesh||typeof mesh.name!=="string"||!Array.isArray(mesh.positions)||!Array.isArray(mesh.indices))throw new TypeError("Mesh fingerprint input requires name, positions and indices arrays.");
  if(mesh.positions.length%3||!mesh.positions.every(Number.isFinite)||mesh.indices.length%3||!mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.positions.length/3))throw new TypeError("Mesh fingerprint input contains invalid geometry.");
  vertices+=mesh.positions.length/3;triangles+=mesh.indices.length/3;feed(mesh.name);feed(mesh.positions.join(","));feed(mesh.indices.join(","));if(mesh.transform!==undefined)feed(Array.isArray(mesh.transform)?mesh.transform.join(","):JSON.stringify(mesh.transform));
 }
 return {hash:(a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0"),meshCount:meshes.length,vertices,triangles};
}
export function createWorldForgeAuthoringPlan({planId,objectName,objectType,units="metres",coordinateFrame={right:"+X",up:"+Y",forward:"+Z"},references,createdAt=new Date().toISOString()}={}){
 clean(planId,"planId",100);clean(objectName,"objectName",120);clean(objectType,"objectType",80);
 if(!["metres","centimetres","millimetres"].includes(units))throw new TypeError("units must be metres|centimetres|millimetres.");
 if(!plain(coordinateFrame)||![coordinateFrame.right,coordinateFrame.up,coordinateFrame.forward].every(v=>typeof v==="string"))throw new TypeError("coordinateFrame requires right/up/forward axes.");
 if(!Array.isArray(references)||references.length<2||references.length>20)throw new RangeError("A reference-driven plan requires 2..20 saved references.");
 const ids=new Set();
 const normalized=references.map(ref=>{
  if(!plain(ref)||typeof ref.id!=="string"||!ref.id.trim()||ids.has(ref.id))throw new TypeError("Reference IDs must be unique non-empty strings.");
  ids.add(ref.id);
  if(typeof ref.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(ref.sha256))throw new TypeError("Each reference requires a SHA-256 content hash.");
  return {id:ref.id,name:clean(ref.name||"Reference","reference name",240),mimeType:clean(ref.mimeType||"image/unknown","reference mimeType",100),size:Number.isInteger(ref.size)&&ref.size>=0?ref.size:0,sha256:ref.sha256.toLowerCase(),sourceUrl:typeof ref.sourceUrl==="string"?ref.sourceUrl:null,sourceTitle:typeof ref.sourceTitle==="string"?ref.sourceTitle:null,referenceUse:typeof ref.referenceUse==="string"?ref.referenceUse:null,license:"unspecified",provenance:ref.sourceUrl?"url-import":"user-uploaded"});
 });
 return {schema:"worldforge.authoring-plan/v1",version:WORLD_FORGE_AUTHORING_PLAN_VERSION,id:planId.trim(),objectName:objectName.trim(),objectType:objectType.trim(),units,coordinateFrame:{right:coordinateFrame.right,up:coordinateFrame.up,forward:coordinateFrame.forward},references:normalized,stages:WORLD_FORGE_AUTHORING_STAGES.map(s=>({...s})),receipts:[],createdAt,updatedAt:createdAt,status:"in-progress"};
}
export function inspectWorldForgeAuthoringPlan(plan){
 if(!plain(plan)||plan.schema!=="worldforge.authoring-plan/v1")throw new TypeError("A valid WorldForge authoring plan is required.");
 const completed=new Set((plan.receipts||[]).map(r=>r.stage));
 const next=WORLD_FORGE_AUTHORING_STAGES.find(s=>!completed.has(s.id))||null;
 return {id:plan.id,objectName:plan.objectName,objectType:plan.objectType,status:next?"in-progress":"complete",currentStage:next?.id||null,currentStageLabel:next?.label||"Все этапы завершены",completedStages:[...completed],remainingStages:WORLD_FORGE_AUTHORING_STAGES.filter(s=>!completed.has(s.id)).map(s=>s.id),referenceCount:plan.references?.length||0,receipts:(plan.receipts||[]).map(r=>({...r})),version:plan.version};
}
export function appendWorldForgeStageReceipt(plan,{stage,note,geometry=null,audit=null,approved=false,confirmedAt=new Date().toISOString()}={}){
 const state=inspectWorldForgeAuthoringPlan(plan),expected=state.currentStage;
 if(!expected)throw new Error("All authoring stages are already complete.");
 if(stage!==expected)throw new Error("Stage order violation: expected "+expected+", received "+stage+".");
 clean(note,"stage note",1000);
 const definition=WORLD_FORGE_AUTHORING_STAGES.find(s=>s.id===stage);
 if(definition.kind==="human"&&approved!==true)throw new Error("Human confirmation is required for "+stage+".");
 if(definition.kind==="geometry"){
  if(!plain(geometry)||typeof geometry.hash!=="string"||!/^[a-f0-9]{16}$/i.test(geometry.hash)||!Number.isInteger(geometry.meshCount)||geometry.meshCount<1||!Number.isInteger(geometry.vertices)||geometry.vertices<3||!Number.isInteger(geometry.triangles)||geometry.triangles<1)throw new TypeError("Geometry stage requires a real geometry fingerprint and non-empty mesh metrics.");
  const previous=[...(plan.receipts||[])].reverse().find(r=>r.geometry?.hash);
  if(previous&&previous.geometry.hash===geometry.hash)throw new Error(stage+" must contain a real geometry change since the previous geometry stage.");
 }
 if(definition.kind==="audit"&&(!plain(audit)||audit.passed!==true||!Number.isInteger(audit.meshCount)||audit.meshCount<1||!Number.isInteger(audit.checkedTriangles)||audit.checkedTriangles<1))throw new Error("Technical review requires a passing live geometry audit with checked meshes and triangles.");
 const receipt={id:plan.id+":"+String((plan.receipts||[]).length+1).padStart(2,"0"),stage,note:note.trim(),confirmedAt,geometry:geometry?{...geometry}:null,audit:audit?{...audit}:null,approved:definition.kind==="human"};
 const next={...plan,receipts:[...(plan.receipts||[]),receipt],updatedAt:confirmedAt};
 next.status=next.receipts.length===WORLD_FORGE_AUTHORING_STAGES.length?"complete":"in-progress";
 return {plan:next,receipt,state:inspectWorldForgeAuthoringPlan(next)};
}
export function invalidateWorldForgeAuthoringQuality(plan,reason="geometry or material changed"){
 if(!plain(plan)||!Array.isArray(plan.receipts))return plan;
 const index=plan.receipts.findIndex(r=>r.stage==="technical-review");
 if(index<0)return plan;
 return {...plan,receipts:plan.receipts.slice(0,index),status:"in-progress",updatedAt:new Date().toISOString(),lastInvalidation:{reason:String(reason).slice(0,240),at:new Date().toISOString(),removedStages:plan.receipts.slice(index).map(r=>r.stage)}};
}
