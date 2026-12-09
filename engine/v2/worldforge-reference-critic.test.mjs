import test from "node:test";
import assert from "node:assert/strict";
import {extractForegroundMask,normalizeMask,compareReferenceFrames,auditComponentGeometry,buildReferenceCriticReport} from "./worldforge-reference-critic.mjs";
function frame(w,h,rect,bg=[8,12,18],fg=[220,220,220]){const data=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++){data.set([...bg,255],i*4);}for(let y=rect[1];y<rect[3];y++)for(let x=rect[0];x<rect[2];x++)data.set([...fg,255],(y*w+x)*4);return {data,width:w,height:h};}
test("foreground mask extracts object and normalized silhouette",()=>{const m=extractForegroundMask(frame(40,30,[10,5,30,25]));assert.equal(m.foregroundPixels,400);assert.equal(normalizeMask(m,64).length,4096);});
test("registered silhouette comparison reports match and mismatch",()=>{const a=frame(40,30,[10,5,30,25]),b=frame(50,40,[15,10,35,30]);assert.equal(compareReferenceFrames(a,b).verdict,"strong-match");const c=frame(40,30,[2,2,12,28]);assert.equal(compareReferenceFrames(a,c).verdict,"reject");});
test("component audit reports missing and degenerate named meshes",()=>{const good={name:"receiver",metadata:{worldForge:{component:"receiver"}},getBoundingInfo:()=>({boundingBox:{minimumWorld:{x:0,y:0,z:0},maximumWorld:{x:1,y:1,z:1}}})};const report=auditComponentGeometry([good],["receiver","stock"]);assert.deepEqual(report.missingComponents,["stock"]);assert.equal(report.passed,false);});
test("critic never accepts an unmeasured reference comparison as semantic approval",()=>{const r=buildReferenceCriticReport({manifest:{visualOnly:true},geometry:{passed:true}});assert.equal(r.accepted,true);assert.ok(r.limitations.some(x=>x.includes("не распознаёт смысл")));});

test("reference critic can detect dark materials against a dark viewport when threshold is lowered",()=>{
 const dark=frame(40,30,[10,5,30,25],[8,12,18],[25,28,30]);
 assert.throws(()=>compareReferenceFrames(dark,dark));
 assert.equal(compareReferenceFrames(dark,dark,{threshold:10}).verdict,"strong-match");
});

test("silhouette comparison identifies whether reference or model render is blank",()=>{const blank=frame(40,30,[0,0,0,0]);const valid=frame(40,30,[10,5,30,25]);assert.throws(()=>compareReferenceFrames(blank,valid),/Референс/);assert.throws(()=>compareReferenceFrames(valid,blank),/Кадр модели/);});

test("left profile reference can be mirrored to the opposite model camera",()=>{const reference=frame(100,50,[10,10,30,40]);const model=frame(100,50,[70,10,90,40]);const result=compareReferenceFrames(reference,model,{flipReferenceX:true});assert.equal(result.iou,1);assert.equal(result.orientationAdjusted,true);});

test("variant-specific front section can be excluded while comparing the shared body",()=>{const make=(front)=>{const data=new Uint8ClampedArray(100*50*4);for(let i=0;i<100*50;i++)data.set([8,12,18,255],i*4);for(let y=15;y<35;y++)for(let x=30;x<80;x++)data.set([220,220,220,255],(y*100+x)*4);for(let y=front[1];y<front[3];y++)for(let x=front[0];x<front[2];x++)data.set([220,220,220,255],(y*100+x)*4);return {data,width:100,height:50};};const reference=make([15,22]),model=make([28,35]);const raw=compareReferenceFrames(reference,model);const adjusted=compareReferenceFrames(reference,model,{ignoreStartFraction:.3});assert.ok(adjusted.referenceMask.reduce((sum,value)=>sum+(value>0?1:0),0)<raw.referenceMask.reduce((sum,value)=>sum+(value>0?1:0),0));assert.ok(adjusted.renderMask.reduce((sum,value)=>sum+(value>0?1:0),0)<raw.renderMask.reduce((sum,value)=>sum+(value>0?1:0),0));assert.equal(adjusted.ignoredStartFraction,.3);});
