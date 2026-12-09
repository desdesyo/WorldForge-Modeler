import test from "node:test";
import assert from "node:assert/strict";
import {createWorldForgeAuthoringPlan,appendWorldForgeStageReceipt,inspectWorldForgeAuthoringPlan,fingerprintAuthoringGeometry,invalidateWorldForgeAuthoringQuality,WORLD_FORGE_AUTHORING_STAGES} from "./worldforge-authoring-plan.mjs";
const refs=[{id:"a",name:"front.jpg",mimeType:"image/jpeg",size:12,sha256:"a".repeat(64),sourceUrl:null},{id:"b",name:"side.jpg",mimeType:"image/jpeg",size:13,sha256:"b".repeat(64),sourceUrl:"https://example.test/side.jpg",sourceTitle:"Side view"}];
const geo=(x=0)=>fingerprintAuthoringGeometry([{name:"part",positions:[x,0,0,1,0,0,0,1,0],indices:[0,1,2]}]);
const make=()=>createWorldForgeAuthoringPlan({planId:"knife-test",objectName:"Hunting knife",objectType:"prop",references:refs});
const advance=(plan,stage,extra={})=>appendWorldForgeStageReceipt(plan,{stage,note:"Reviewed stage "+stage, ...extra}).plan;
test("plan requires two uniquely identified references with SHA-256 provenance",()=>{
 assert.throws(()=>createWorldForgeAuthoringPlan({planId:"x",objectName:"x",objectType:"x",references:[refs[0]]}),/2..20/);
 assert.throws(()=>createWorldForgeAuthoringPlan({planId:"x",objectName:"x",objectType:"x",references:[refs[0],{...refs[1],sha256:"bad"}]}),/SHA-256/);
 const p=make();assert.equal(p.references[1].provenance,"url-import");assert.equal(p.references[0].license,"unspecified");assert.equal(p.references[0].sha256,"a".repeat(64));
});
test("stage receipts are ordered, append-only, and require human approval for reference and visual gates",()=>{
 let p=make();assert.equal(inspectWorldForgeAuthoringPlan(p).currentStage,"references");
 assert.throws(()=>appendWorldForgeStageReceipt(p,{stage:"references",note:"yes"}),/Human confirmation/);
 p=advance(p,"references",{approved:true});
 assert.throws(()=>appendWorldForgeStageReceipt(p,{stage:"details",note:"skip",geometry:geo()}),/order violation/);
 p=advance(p,"blockout",{geometry:geo()});
 p=advance(p,"primary-forms",{geometry:geo(.1)});
 assert.throws(()=>appendWorldForgeStageReceipt(p,{stage:"details",note:"no geometry change",geometry:geo(.1)}),/real geometry change/);
 p=advance(p,"details",{geometry:geo(.2)});
 p=advance(p,"technical-review",{audit:{passed:true,meshCount:1,checkedTriangles:1}});
 assert.throws(()=>appendWorldForgeStageReceipt(p,{stage:"visual-review",note:"approved"}),/Human confirmation/);
 p=advance(p,"visual-review",{approved:true});
 assert.equal(inspectWorldForgeAuthoringPlan(p).status,"complete");
 assert.equal(p.receipts.length,WORLD_FORGE_AUTHORING_STAGES.length);
});
test("geometry fingerprint is deterministic and rejects malformed geometry",()=>{
 assert.deepEqual(geo(),geo());assert.notEqual(geo().hash,geo(.1).hash);assert.notEqual(fingerprintAuthoringGeometry([{name:"part",positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],transform:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]).hash,fingerprintAuthoringGeometry([{name:"part",positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],transform:[2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]).hash);
 assert.throws(()=>fingerprintAuthoringGeometry([{name:"bad",positions:[0,0,NaN],indices:[0,0,0]}]),/invalid geometry/);
});
test("post-review mutations invalidate only technical and visual approval",()=>{
 let p=make();p=advance(p,"references",{approved:true});p=advance(p,"blockout",{geometry:geo()});p=advance(p,"primary-forms",{geometry:geo(.1)});p=advance(p,"details",{geometry:geo(.2)});p=advance(p,"technical-review",{audit:{passed:true,meshCount:1,checkedTriangles:1}});
 const next=invalidateWorldForgeAuthoringQuality(p,"geometry changed");assert.equal(next.receipts.length,4);assert.equal(inspectWorldForgeAuthoringPlan(next).currentStage,"technical-review");
});
