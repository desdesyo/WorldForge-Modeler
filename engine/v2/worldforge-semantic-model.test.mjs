import test from "node:test";
import assert from "node:assert/strict";
import {WORLDFORGE_SEMANTIC_SCHEMA,normalizeSemanticToken,validateSemanticComponent,resolveSemanticComponent,semanticSurfaceFrame,scaleForSemanticDimensions,createSemanticModelIndex,createSemanticChangeRecord,validateSemanticFrame} from "./worldforge-semantic-model.mjs";
const components=[
 {id:"magazine",meshName:"TEC9_Magazine",label:"Магазин",aliases:["магазин","mag","обойма"],dimensions:{x:.025,y:.18,z:.025},surfaces:["left","right","front"]},
 {id:"barrel",meshName:"TEC9_Barrel",label:"Ствол",aliases:["ствол","barrel","ствольная часть"],dimensions:{x:.02,y:.02,z:.16},surfaces:["left","right","top"]}
];
test("normalizes Russian aliases and resolves a unique named component",()=>{
 assert.equal(normalizeSemanticToken(" МАГАЗИН "), "магазин");
 assert.equal(normalizeSemanticToken("Ёмкость_для патронов"), "емкость для патронов");
 assert.equal(resolveSemanticComponent(components,"обойма").component.id,"magazine");
});
test("returns ambiguity instead of guessing between components",()=>{
 const list=[...components,{...components[0],id:"spare-mag",meshName:"SpareMag"}];
 assert.equal(resolveSemanticComponent(list,"магазин").status,"ambiguous");
});
test("rejects incomplete semantic component records",()=>{
 assert.throws(()=>validateSemanticComponent({id:"x",meshName:"x",label:"x",aliases:"магазин"}),/aliases/);
});
test("defines camera-independent object-relative side frames",()=>{
 assert.deepEqual(semanticSurfaceFrame("left").normal,{x:-1,y:0,z:0});
 assert.deepEqual(semanticSurfaceFrame("left").tangent,{x:0,y:0,z:1});
 assert.deepEqual(semanticSurfaceFrame("left",{right:"+Z",up:"+Y",forward:"-X"}).normal,{x:0,y:0,z:-1});
 assert.deepEqual(semanticSurfaceFrame("left",{right:"+Z",up:"+Y",forward:"-X"}).tangent,{x:-1,y:0,z:0});
 assert.deepEqual(validateSemanticFrame({right:"Z",up:"Y",forward:"-X"}),{right:"+Z",up:"+Y",forward:"-X"});
 assert.throws(()=>validateSemanticFrame({right:"+X",up:"+Y",forward:"-Z"}),/right-handed/);
 assert.throws(()=>semanticSurfaceFrame("camera-left"),/Unknown/);
});
test("computes non-destructive dimension scale ratios",()=>{
 assert.deepEqual(scaleForSemanticDimensions({x:2,y:3,z:4},{x:2,y:6,z:8}),{x:1,y:2,z:2});
 assert.throws(()=>scaleForSemanticDimensions({x:0,y:1,z:1},{x:1,y:1,z:1}),/positive/);
});
test("builds a stable semantic model index and revision record",()=>{
 const index=createSemanticModelIndex({modelId:"tec9",name:"TEC-9",components});
 assert.equal(index.schema,WORLDFORGE_SEMANTIC_SCHEMA);
 assert.equal(index.components.length,2);
 assert.throws(()=>createSemanticModelIndex({modelId:"x",name:"x",components:[components[0],components[0]]}),/Duplicate/);
 const change=createSemanticChangeRecord({id:"r2",revision:2,targetComponentId:"magazine",operation:"set-dimensions",before:{y:.18},after:{y:.24},userNote:"Удлинить магазин"});
 assert.equal(change.revision,2);
});

test("semantic index accepts components whose optional bounds and axis roles are not available",()=>{
 const index=createSemanticModelIndex({modelId:"unknown-prop",name:"Unknown prop",components:[{id:"mesh",meshName:"Mesh",label:"Mesh",aliases:[],dimensions:null,localCenter:null,axisRoles:null}]});
 assert.equal(index.components.length,1);
});
