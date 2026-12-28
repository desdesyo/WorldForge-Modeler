import test from "node:test";
import assert from "node:assert/strict";
import {
  auditTec9ReferenceInventory,createTec9ReferenceAnalysis,createTec9ReferenceAlignment,
  createTec9ReferenceVerification,createTec9SilhouetteEvidence,fingerprintTec9Geometry,fingerprintTec9GeometryIfPresent,getTec9ReferenceComparisonOptions,getTec9ProfileCameraAlpha,assertTec9ReferenceFirstAllowed
} from "./worldforge-tec9-reference-policy.mjs";
const refs=[
 {id:"tec9-original-left",url:"https://example.test/left.jpg"},
 {id:"tec9-original-right",url:"https://example.test/right.jpg"}
];
const observations={
 "tec9-original-left":["upper receiver silhouette","muzzle profile","grip and magazine junction"],
 "tec9-original-right":["rear cap contour","sight rail profile","trigger guard outline"]
};
function prepared(){
 const analysis=createTec9ReferenceAnalysis({modelId:"tec9-r4-authored-independent-v2",references:refs,observations});
 const alignment=createTec9ReferenceAlignment({modelId:analysis.modelId,analysis,lengthMm:330,axisMap:{length:"x",height:"y",width:"z"}});
 return {analysis,alignment};
}
test("TEC-9 inventory requires both named real reference views",()=>{
 assert.equal(auditTec9ReferenceInventory(refs).passed,true);
 assert.deepEqual(auditTec9ReferenceInventory(refs.slice(0,1)).missingViews,["tec9-original-right"]);
});
test("analysis requires three concrete observations for each reference view",()=>{
 assert.throws(()=>createTec9ReferenceAnalysis({modelId:"tec9-r4",references:refs,observations:{...observations,"tec9-original-right":["one"]}}),/минимум три/);
 assert.equal(prepared().analysis.referenceIds.length,2);
});
test("alignment requires a measured scale and unique axes",()=>{
 const {analysis}=prepared();
 assert.throws(()=>createTec9ReferenceAlignment({modelId:analysis.modelId,analysis,lengthMm:0,axisMap:{length:"x",height:"y",width:"z"}}),/positive/);
 assert.throws(()=>createTec9ReferenceAlignment({modelId:analysis.modelId,analysis,lengthMm:330,axisMap:{length:"x",height:"x",width:"z"}}),/unique/);
});
test("verification is tied to both views and a geometry fingerprint",()=>{
 const {analysis,alignment}=prepared(),signature="geometry-hash-1";
 const verification=createTec9ReferenceVerification({modelId:analysis.modelId,scope:"blockout",analysis,alignment,approvedViewIds:analysis.referenceIds,notes:{"tec9-original-left":"Profile checked","tec9-original-right":"Rear profile checked"},geometrySignature:signature});
 assert.equal(verification.approved,true);
 assert.throws(()=>createTec9ReferenceVerification({modelId:analysis.modelId,scope:"blockout",analysis,alignment,approvedViewIds:["tec9-original-left"],notes:{"tec9-original-left":"checked"},geometrySignature:signature}),/оба обязательных ракурса/);
});
test("geometry edits and snapshots are blocked until analysis, alignment and stage review exist",()=>{
 const {analysis,alignment}=prepared(),modelId=analysis.modelId;
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"GEOMETRY.DEFORM"}),/REFERENCE.ANALYZE/);
 const evidence={referenceAnalysis:analysis,referenceAlignment:alignment};
 assert.doesNotThrow(()=>assertTec9ReferenceFirstAllowed({modelId,op:"GEOMETRY.DEFORM",evidence}));
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature:"geometry-hash-1"}),/REFERENCE.SILHOUETTE.CHECK/);
 evidence.referenceVerifications={blockout:{approved:true,modelId,geometrySignature:"old-geometry-hash"}};
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature:"new-geometry-hash"}),/REFERENCE.SILHOUETTE.CHECK/);
 evidence.referenceVerifications.blockout.geometrySignature="geometry-hash-1";
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature:"geometry-hash-1"}),/SILHOUETTE.CHECK/);
 evidence.referenceSilhouetteChecks={blockout:{approved:true,modelId,geometrySignature:"geometry-hash-1",requiredViewIds:["tec9-original-left","tec9-original-right"]}};
 assert.doesNotThrow(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature:"geometry-hash-1"}));
});

test("an empty reference-aligned TEC-9 project can accept its first typed geometry command without a fake fingerprint",()=>{
 const {analysis,alignment}=prepared(),modelId=analysis.modelId;
 const emptySignature=fingerprintTec9GeometryIfPresent([]);
 assert.equal(emptySignature,null);
 assert.doesNotThrow(()=>assertTec9ReferenceFirstAllowed({
  modelId,op:"GEOMETRY.CREATE_MESH",evidence:{referenceAnalysis:analysis,referenceAlignment:alignment},geometrySignature:emptySignature
 }));
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"GEOMETRY.CREATE_MESH",evidence:{},geometrySignature:emptySignature}),/REFERENCE.ANALYZE/);
});

test("profile cameras face the correct opposite sides of the TEC-9",()=>{
 assert.equal(getTec9ProfileCameraAlpha("tec9-original-left"),Math.PI*1.5);
 assert.equal(getTec9ProfileCameraAlpha("tec9-original-right"),Math.PI/2);
 assert.throws(()=>getTec9ProfileCameraAlpha("unknown-view"),/Unknown TEC-9 profile camera/);
});

test("left profile uses original reference orientation; right profile is mirrored for the opposite camera",()=>{
 assert.deepEqual(getTec9ReferenceComparisonOptions("tec9-original-left"),{threshold:26,size:192,ignoreStartFraction:0.18});
 assert.deepEqual(getTec9ReferenceComparisonOptions("tec9-original-right"),{threshold:26,size:192,flipReferenceX:true});
 assert.throws(()=>getTec9ReferenceComparisonOptions("unknown-view"),/Unknown TEC-9 profile reference/);
});

test("non-TEC9 projects are not affected by TEC-9 policy",()=>{
 assert.doesNotThrow(()=>assertTec9ReferenceFirstAllowed({modelId:"cat-figurine",op:"GEOMETRY.DEFORM"}));
});
test("empty scene has a stable initial geometry fingerprint",()=>{
 assert.match(fingerprintTec9Geometry([]),/^tec9-geometry-fnv1a-[0-9a-f]{8}$/);
 assert.equal(fingerprintTec9Geometry([]),fingerprintTec9Geometry([]));
 assert.throws(()=>fingerprintTec9Geometry(null),/mesh list/);
});
test("geometry fingerprint changes when vertex coordinates change",()=>{
 const make=x=>({name:"receiver",getVerticesData:()=>[x,0,0],getIndices:()=>[0,1,2]});
 assert.notEqual(fingerprintTec9Geometry([make(1)]),fingerprintTec9Geometry([make(2)]));
});

test("automated silhouette evidence requires both views and a 72 percent IoU floor",()=>{
 const {analysis,alignment}=prepared(),modelId=analysis.modelId,geometrySignature="geometry-hash-silhouette";
 const comparisons=[
  {viewId:"tec9-original-left",iou:.91,verdict:"strong-match"},
  {viewId:"tec9-original-right",iou:.78,verdict:"review"}
 ];
 const evidence=createTec9SilhouetteEvidence({modelId,scope:"blockout",analysis,alignment,geometrySignature,comparisons});
 assert.equal(evidence.approved,true);
 assert.equal(evidence.minIoU,.78);
 assert.throws(()=>createTec9SilhouetteEvidence({modelId,scope:"blockout",analysis,alignment,geometrySignature,comparisons:[comparisons[0]]}),/оба профильных ракурса/);
 assert.equal(createTec9SilhouetteEvidence({modelId,scope:"blockout",analysis,alignment,geometrySignature,comparisons:[comparisons[0],{...comparisons[1],iou:.71}]}).approved,false);
});
test("blockout and final acceptance require current automated silhouette checks",()=>{
 const {analysis,alignment}=prepared(),modelId=analysis.modelId,geometrySignature="geometry-hash-current";
 const verification={approved:true,modelId,geometrySignature};
 const evidence={referenceAnalysis:analysis,referenceAlignment:alignment,referenceVerifications:{blockout:verification,final:verification}};
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature}),/SILHOUETTE.CHECK/);
 evidence.referenceSilhouetteChecks={blockout:{approved:true,modelId,geometrySignature,requiredViewIds:["tec9-original-left","tec9-original-right"]}};
 assert.doesNotThrow(()=>assertTec9ReferenceFirstAllowed({modelId,op:"MFG.BLOCKOUT.SAVE",evidence,geometrySignature}));
 assert.throws(()=>assertTec9ReferenceFirstAllowed({modelId,op:"accept_artifact",evidence,geometrySignature}),/SILHOUETTE.CHECK/);
});
