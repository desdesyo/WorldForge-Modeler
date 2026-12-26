import test from "node:test";
import assert from "node:assert/strict";
import {
 WORLDFORGE_COMMAND_SCHEMA,WORLDFORGE_COMMAND_DB_VERSION,WORLDFORGE_PART_CATALOG,
 WORLDFORGE_COMMAND_TEMPLATES,WORLDFORGE_COMMAND_CAPABILITIES,
 getWorldForgeCommandTemplate,validateWorldForgeCommand,createWorldForgeCommandManifest,worldForgeModelVectorToLocal,worldForgeModelScaleToLocal
} from "./worldforge-command-database.mjs";

test("command database is versioned and has a complete typed template library",()=>{
 assert.equal(WORLDFORGE_COMMAND_SCHEMA,"solo.worldforge.command/v1");
 assert.ok(WORLDFORGE_COMMAND_DB_VERSION);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.length>=15);
 for(const item of WORLDFORGE_COMMAND_TEMPLATES){
  assert.ok(item.id&&item.command&&item.label&&item.category&&item.template.op===item.command);
  assert.ok(WORLDFORGE_COMMAND_CAPABILITIES[item.command]);
 }
});

test("autopilot commands are registered, typed, and have no undocumented parameters",()=>{
 for(const op of ["AUTOPILOT.INSPECT","AUTOPILOT.RUN_CURRENT_STAGE"]){
  assert.equal(validateWorldForgeCommand({op}).op,op);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===op));
 }
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["AUTOPILOT.INSPECT"].mutates,false);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["AUTOPILOT.RUN_CURRENT_STAGE"].mutates,true);
 assert.throws(()=>validateWorldForgeCommand({op:"AUTOPILOT.INSPECT",stage:"high-poly"}),/does not accept field/);
 assert.throws(()=>validateWorldForgeCommand({op:"AUTOPILOT.RUN_CURRENT_STAGE",action:"create_mfg_low_poly"}),/does not accept field/);
});

test("shared project open, save and checkpoint restore are universal typed commands",()=>{
 assert.equal(validateWorldForgeCommand({op:"PROJECT.OPEN_SHARED",projectId:"shared-project-01",version:"latest"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"PROJECT.OPEN_SHARED",projectId:"shared-project-01",version:3}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"PROJECT.OPEN_SHARED",projectId:"bad/id"}),/safe shared projectId/);
 assert.equal(validateWorldForgeCommand({op:"PROJECT.SAVE"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"PROJECT.IMPORT_GLB",base64:"A".repeat(100),name:"Imported",metadata:{modelId:"shared-project-01"}}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"PROJECT.IMPORT_GLB",base64:"bad",name:"Imported"}),/valid base64 GLB/);
 assert.throws(()=>validateWorldForgeCommand({op:"PROJECT.IMPORT_GLB",base64:"A".repeat(100),name:"Imported",metadata:{modelId:"../escape"}}),/safe project identity/);
 assert.equal(validateWorldForgeCommand({op:"PROJECT.CHECKPOINT.RESTORE",checkpoint:{schemaVersion:1,modelId:"shared-project-01"}}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"PROJECT.CHECKPOINT.RESTORE",checkpoint:{schemaVersion:2,modelId:"shared-project-01"}}),/schemaVersion 1/);
 assert.throws(()=>validateWorldForgeCommand({op:"PROJECT.CHECKPOINT.RESTORE",checkpoint:{schemaVersion:1,modelId:"../outside"}}),/safe modelId/);
});

test("MFG reference intake commands accept only the two fixed TEC-9 photo sources",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-left"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-right"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MFG.REFERENCE.CONFIRM"}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.REFERENCE.IMPORT",viewId:"https://example.com/image.jpg"}),/only the two verified/);
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-left",url:"https://example.com"}),/does not accept field/);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.REFERENCE.IMPORT"].stage,"references");
});

test("MFG Blockout snapshot command is a typed, argument-free operation",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.BLOCKOUT.SAVE"}).op,"MFG.BLOCKOUT.SAVE");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.BLOCKOUT.SAVE"].stage,"blockout");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.BLOCKOUT.SAVE",stage:"high-poly"}),/does not accept field/);
});

test("MFG High Poly snapshot command is a typed, argument-free operation",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.HIGH_POLY.SAVE"}).op,"MFG.HIGH_POLY.SAVE");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.HIGH_POLY.SAVE"].stage,"high-poly");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.HIGH_POLY.SAVE",stage:"blockout"}),/does not accept field/);
});

test("MFG High Poly reopen is a typed argument-free correction command",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.HIGH_POLY.REOPEN"}).op,"MFG.HIGH_POLY.REOPEN");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.HIGH_POLY.REOPEN"].stage,"low-poly-reopen");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.HIGH_POLY.REOPEN",force:true}),/does not accept field/);
});

test("MFG UV diagnostic is a typed argument-free command",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.UV.INSPECT"}).op,"MFG.UV.INSPECT");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.UV.INSPECT"].stage,"uv");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.UV.INSPECT",target:"all"}),/does not accept field/);
});

test("MFG UV unwrap is a typed mutating operation limited to High Poly",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.UV.UNWRAP"}).op,"MFG.UV.UNWRAP");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.UV.UNWRAP"].stage,"high-poly");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.UV.UNWRAP",padding:0.2}),/does not accept field/);
});

test("MFG Low Poly UV unwrap is a typed mutating operation limited to UV stage",()=>{
 assert.equal(validateWorldForgeCommand({op:"MFG.UV.UNWRAP_LOW_POLY"}).op,"MFG.UV.UNWRAP_LOW_POLY");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MFG.UV.UNWRAP_LOW_POLY"].stage,"uv");
 assert.throws(()=>validateWorldForgeCommand({op:"MFG.UV.UNWRAP_LOW_POLY",padding:0.2}),/does not accept field/);
});

test("TEC-9 catalog defines semantic parts and assembly groups without guessing mesh names",()=>{
 const catalog=WORLDFORGE_PART_CATALOG.tec9;
 assert.ok(catalog.parts.some(part=>part.id==="barrel"));
 assert.ok(catalog.parts.some(part=>part.id==="front-sight"));
 assert.ok(catalog.parts.some(part=>part.id==="rear-sight"));
 assert.ok(catalog.parts.some(part=>part.id==="magazine"));
 assert.ok(catalog.groups.some(group=>group.id==="upper-assembly"));
 assert.ok(catalog.parts.every(part=>part.label&&part.aliases.length&&part.group));
 assert.equal(catalog.coordinateFrame.units,"metres");
});

test("command lookup returns detached templates",()=>{
 const a=getWorldForgeCommandTemplate("geometry.bevel");
 assert.equal(a.command,"GEOMETRY.BEVEL");
 a.template.width=99;
 assert.notEqual(getWorldForgeCommandTemplate("geometry.bevel").template.width,99);
 assert.equal(getWorldForgeCommandTemplate("GEOMETRY.BEVEL").id,"geometry.bevel");
});

test("typed transform, geometry, material and batch commands validate",()=>{
 assert.equal(validateWorldForgeCommand({op:"TRANSFORM.APPLY",target:"barrel",space:"local",position:{x:0,y:0,z:1},rotationDeg:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.BEVEL",target:"receiver",width:.02}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.BEVEL",target:"receiver",width:.02,bevelMaterialIndex:2}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.BEVEL",target:"receiver",width:.02,bevelMaterialIndex:-1}),/non-negative integer/i);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.SUBDIVIDE",target:"receiver",levels:2}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MATERIAL.ASSIGN",target:"receiver",name:"steel",baseColor:"#777777",roughness:.4,metallic:.8}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"BATCH.RUN",commands:[{op:"PART.SELECT",target:"receiver"},{op:"INSPECT.COMPONENT",target:"receiver"}]}).ok,true);
});

test("unsafe, ambiguous and unsupported commands fail closed",()=>{
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.DEFORM",target:"receiver",deformMode:"translate",region:{shape:"box",min:{x:-1,y:-1,z:-1},max:{x:1,y:1,z:1}},vector:{x:0,y:.1,z:0},falloff:.05}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.DEFORM",target:"receiver",deformMode:"translate",region:{shape:"box",min:{x:1,y:1,z:1},max:{x:0,y:0,z:0}},vector:{x:0,y:.1,z:0},falloff:.05}),/min must be below max/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.BEVEL",target:"receiver",width:-1}),/positive/);
 assert.throws(()=>validateWorldForgeCommand({op:"TRANSFORM.APPLY",target:"receiver",space:"local",position:{x:0,y:NaN,z:0}}),/finite/);
 assert.throws(()=>validateWorldForgeCommand({op:"MATERIAL.ASSIGN",target:"receiver",name:"steel",baseColor:"red",roughness:2,metallic:0}),/#RRGGBB/);
 assert.throws(()=>validateWorldForgeCommand({op:"BATCH.RUN",commands:[{op:"BATCH.RUN",commands:[{op:"PART.LIST"}]}]}),/Nested|Вложенные/);
 assert.throws(()=>validateWorldForgeCommand({op:"DELETE.EVERYTHING"}),/Неизвестная команда/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.BEVEL",target:"receiver",width:.02,typo:4}),/does not accept field/);
});

test("per-model manifest keeps stable schema, coordinate frame and semantic identities",()=>{
 const manifest=createWorldForgeCommandManifest("tec9",{revision:7,parts:[{id:"barrel",meshName:"Mesh_12"}],groups:[]});
 assert.equal(manifest.modelId,"tec9");
 assert.equal(manifest.revision,7);
 assert.equal(manifest.parts[0].meshName,"Mesh_12");
 assert.equal(manifest.coordinateFrame.units,"metres");
});

test("command templates are all accepted by the runtime validator",()=>{
 for(const item of WORLDFORGE_COMMAND_TEMPLATES){
  const copy=structuredClone(item.template);
  assert.doesNotThrow(()=>validateWorldForgeCommand(copy),item.command);
 }
});

test("modifier stack control commands are present and validated",()=>{
 for(const op of ["GEOMETRY.STACK.INSPECT","GEOMETRY.STACK.APPLY","GEOMETRY.STACK.DISCARD","GEOMETRY.STACK.REFRESH"]){
  assert.equal(validateWorldForgeCommand({op}).op,op);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===op));
 }
});

test("model-space coordinates follow each model's signed right/up/forward frame",()=>{
 const r4={right:"+Z",up:"+Y",forward:"-X"};
 assert.deepEqual(worldForgeModelVectorToLocal({x:1,y:2,z:3},r4),{x:-3,y:2,z:1});
 assert.deepEqual(worldForgeModelScaleToLocal({x:2,y:3,z:4},r4),{x:4,y:3,z:2});
 assert.deepEqual(worldForgeModelVectorToLocal({x:1,y:2,z:3}),{x:1,y:2,z:3});
});
test("model-space deformation is typed and scale factors cannot collapse or invert geometry",()=>{
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.DEFORM",target:"receiver",space:"model",deformMode:"scale",region:{shape:"sphere",center:{x:0,y:0,z:0},radius:.5},vector:{x:1.1,y:1,z:1},falloff:.05}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.DEFORM",target:"receiver",space:"model",deformMode:"scale",region:{shape:"sphere",center:{x:0,y:0,z:0},radius:.5},vector:{x:0,y:1,z:1},falloff:.05}),/scale factors must be positive/);
});

test("transform templates default to model coordinates and accept explicit model space",()=>{
 assert.equal(getWorldForgeCommandTemplate("transform.apply").template.space,"model");
 assert.equal(validateWorldForgeCommand({op:"TRANSFORM.APPLY",target:"receiver",space:"model",position:{x:.1,y:0,z:.02}}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"TRANSFORM.APPLY",target:"receiver",space:"screen",position:{x:0,y:0,z:0}}),/space local\|model\|world/);
});

test("coordinate frames must be unique right-handed signed axis bases",()=>{
 assert.throws(()=>createWorldForgeCommandManifest("bad",{coordinateFrame:{right:"+X",up:"+X",forward:"+Z"}}),/three unique axes/);
 assert.throws(()=>worldForgeModelVectorToLocal({x:1,y:2,z:3},{right:"+X",up:"+Y",forward:"-Z"}),/right-handed/);
 assert.equal(createWorldForgeCommandManifest("r4",{coordinateFrame:{right:"+Z",up:"+Y",forward:"-X"}}).coordinateFrame.right,"+Z");
});

test("model-space transform validation advertises all supported coordinate spaces",()=>{
 assert.throws(()=>validateWorldForgeCommand({op:"TRANSFORM.APPLY",target:"receiver",space:"screen"}),/space local\|model\|world/);
});

test("TEC-9 reference-first commands require per-view observations, measured scale, and two-view verification",()=>{
 const observations={
  "tec9-original-left":["upper receiver front contour","top rail and sight line","grip-to-magazine junction"],
  "tec9-original-right":["rear receiver cap outline","side plate boundary","trigger guard profile"]
 };
 assert.equal(validateWorldForgeCommand({op:"REFERENCE.ANALYZE",observations}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.ANALYZE",observations:{"tec9-original-left":["one"],"tec9-original-right":["two"]}}),/three concrete observations/);
 assert.equal(validateWorldForgeCommand({op:"REFERENCE.ALIGN",lengthMm:330,axisMap:{length:"x",height:"y",width:"z"}}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.ALIGN",lengthMm:0,axisMap:{length:"x",height:"y",width:"z"}}),/positive lengthMm/);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.ALIGN",lengthMm:330,axisMap:{length:"x",height:"x",width:"z"}}),/unique x\/y\/z axes/);
 assert.equal(validateWorldForgeCommand({op:"REFERENCE.VERIFY",scope:"blockout",approvedViewIds:["tec9-original-left","tec9-original-right"],notes:{"tec9-original-left":"left checked","tec9-original-right":"right checked"}}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.VERIFY",scope:"final",approvedViewIds:["tec9-original-left"],notes:{"tec9-original-left":"checked"}}),/both verified TEC-9 views/);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.VERIFY",scope:"blockout",approvedViewIds:["tec9-original-left","tec9-original-right"],notes:{"tec9-original-left":"checked"}}),/separate visual comparison note/);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["REFERENCE.ANALYZE"].stage,"references");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["REFERENCE.ALIGN"].stage,"references");
 assert.deepEqual(WORLDFORGE_COMMAND_CAPABILITIES["REFERENCE.VERIFY"].stage,["blockout","high-poly","visual-review"]);
});

test("automatic TEC-9 silhouette check is a typed two-profile stage command",()=>{
 const command={op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"};
 assert.equal(validateWorldForgeCommand(command).ok,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command==="REFERENCE.SILHOUETTE.CHECK"));
 assert.deepEqual(WORLDFORGE_COMMAND_CAPABILITIES["REFERENCE.SILHOUETTE.CHECK"].stage,["blockout","high-poly","visual-review"]);
 assert.throws(()=>validateWorldForgeCommand({op:"REFERENCE.SILHOUETTE.CHECK",scope:"draft"}),/scope must be blockout/);
});

test("root-scale command validates positive axis values and an explicit mode",()=>{assert.equal(validateWorldForgeCommand({op:"MODEL.ROOT.SCALE",scale:{x:.67,y:.67,z:.67},mode:"relative"}).ok,true);assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MODEL.ROOT.SCALE"].stage[0],"blockout");assert.throws(()=>validateWorldForgeCommand({op:"MODEL.ROOT.SCALE",scale:{x:0,y:1,z:1}}),/positive finite/);assert.throws(()=>validateWorldForgeCommand({op:"MODEL.ROOT.SCALE",scale:{x:1,y:1,z:1},mode:"world"}),/mode must be/);});

test("texture painting and render inspection are exposed as implemented command capabilities",()=>{
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MATERIAL.TEXTURE"].status,"implemented");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["MATERIAL.TEXTURE"].mutates,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["INSPECT.RENDER"].status,"implemented");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["INSPECT.RENDER"].mutates,false);
 assert.equal(validateWorldForgeCommand({op:"INSPECT.RENDER"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.5,y:.5},channel:"albedo",color:"#aabbcc",radius:16,opacity:.8}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.2,y:.8},channel:"roughness",value:.6}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.5,y:.5},channel:"mask",hide:true}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:1.2,y:.5}}),/uv.*0..1/);
 assert.throws(()=>validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.5,y:.5},channel:"emissive"}),/channel must be/);
 assert.throws(()=>validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.5,y:.5},channel:"metallic",value:2}),/value must be 0..1/);
 assert.throws(()=>validateWorldForgeCommand({op:"MATERIAL.TEXTURE",uv:{x:.5,y:.5},radius:300}),/radius must be/);
});

test("Boolean and remesh are first-class implemented typed commands",()=>{
 for(const op of ["GEOMETRY.BOOLEAN","GEOMETRY.REMESH"]){
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].status,"implemented");
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].mutates,true);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===op));
 }
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.BOOLEAN",target:"A",tool:"B",operation:"subtract"}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.REMESH",target:"A",targetEdgeLength:.08,iterations:3,smoothing:.1}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.BOOLEAN",target:"A",tool:"A",operation:"union"}),/distinct tool/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.BOOLEAN",target:"A",tool:"B",operation:"xor"}),/union\|subtract\|intersect/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.REMESH",target:"A",targetEdgeLength:0}),/positive/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.REMESH",target:"A",targetEdgeLength:.1,iterations:7}),/1..6/);
});


test("GEOMETRY.INSET accepts multiple unique triangle indices through the typed command API",()=>{
 const command={op:"GEOMETRY.INSET",target:"closed-solid",faceIndices:[0,1,4],width:.05,clampOverlap:true};
 assert.equal(validateWorldForgeCommand(command).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[command.op].status,"implemented");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[command.op].mutates,true);
 assert.throws(()=>validateWorldForgeCommand({...command,faceIndices:[]}),/non-empty array/i);
 assert.throws(()=>validateWorldForgeCommand({...command,faceIndices:[0,1,0]}),/must not contain duplicates/i);
 assert.throws(()=>validateWorldForgeCommand({...command,width:0}),/width must be positive/i);
});

test("Separate, Split and Join are registered typed geometry operations with strict inputs",()=>{
 for(const op of ["GEOMETRY.SEPARATE","GEOMETRY.SPLIT","GEOMETRY.JOIN"]){
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].status,"implemented");
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].mutates,true);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===op));
 }
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.SEPARATE",target:"mesh_A",maxComponents:32,maxTriangles:1000}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.SPLIT",target:"mesh_A",faceIndices:[0,2]}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.JOIN",targets:["mesh_A","mesh_B"]}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.SEPARATE",target:"mesh_A",maxComponents:0}),/maxComponents/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.SPLIT",target:"mesh_A",faceIndices:[]}),/faceIndices/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.SPLIT",target:"mesh_A",faceIndices:[0],unsafe:true}),/does not accept field/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.JOIN",targets:["mesh_A"]}),/at least two/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.JOIN",target:"group",targets:["mesh_A","mesh_B"]}),/exactly one/);
});

test("Weld and Fill Holes are first-class validated geometry commands",()=>{
 for(const op of ["GEOMETRY.WELD","GEOMETRY.FILL_HOLES"]){
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].status,"implemented");
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[op].mutates,true);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===op));
 }
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.WELD",target:"A",tolerance:.001,preserveUVSeams:true,preserveMaterialSeams:true}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.FILL_HOLES",target:"A",boundaryLoop:[0,1,2],planarityTolerance:.001}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.WELD",target:"A",tolerance:0}),/positive/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.WELD",target:"A",tolerance:.001,preserveUVSeams:"yes"}),/must be boolean/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.FILL_HOLES",target:"A",boundaryLoop:[0,1]}),/at least three/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.FILL_HOLES",target:"A",boundaryLoop:[0,1,2],planarityTolerance:-1}),/non-negative/);
});

 
test("GEOMETRY.DELETE is a typed, active-project replacement command",()=>{
 const command={op:"GEOMETRY.DELETE",target:"all"};
 assert.equal(validateWorldForgeCommand(command).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[command.op].mutates,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===command.op));
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.DELETE"}),/requires a target/);
});

test("CREATE_MESH is a typed, bounded component authoring command",()=>{
 const valid={op:"GEOMETRY.CREATE_MESH",name:"knife blade test",positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],uvs:[0,0,1,0,0,1],colors:[1,0,0,1,0,1,0,1,0,0,1,1],material:{color:"#778899",roughness:.4,metallic:.7},position:{x:0,y:0,z:0},rotationDeg:{x:0,y:0,z:0}};
 assert.equal(validateWorldForgeCommand(valid).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["GEOMETRY.CREATE_MESH"].mutates,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command==="GEOMETRY.CREATE_MESH"));
 assert.throws(()=>validateWorldForgeCommand({...valid,positions:[0,0,0,NaN,0,0,0,1,0]}),/finite xyz/);
 assert.throws(()=>validateWorldForgeCommand({...valid,indices:[0,1,9]}),/valid triangle indices/);
 assert.throws(()=>validateWorldForgeCommand({...valid,uvs:[0,0]}),/two finite values per vertex/);
 assert.throws(()=>validateWorldForgeCommand({...valid,colors:[2,0,0,1,0,1,0,1,0,0,1,1]}),/RGBA values in 0..1/);
 assert.throws(()=>validateWorldForgeCommand({...valid,maxVertices:2}),/vertex budget/);
 assert.throws(()=>validateWorldForgeCommand({...valid,maxTriangles:0}),/triangle budget/);
 assert.throws(()=>validateWorldForgeCommand({...valid,material:{color:"red"}}),/#RRGGBB/);
 assert.throws(()=>validateWorldForgeCommand({...valid,extra:true}),/does not accept field/);
});

test("VIEW.SET_CAMERA validates reproducible camera presets",()=>{
 const valid={op:"VIEW.SET_CAMERA",alpha:Math.PI/2,beta:.2,radius:3.6,target:{x:.2,y:0,z:0}};
 assert.equal(validateWorldForgeCommand(valid).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[valid.op].mutates,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===valid.op));
 assert.throws(()=>validateWorldForgeCommand({...valid,beta:0}),/beta/);
 assert.throws(()=>validateWorldForgeCommand({...valid,radius:0}),/radius/);
 assert.throws(()=>validateWorldForgeCommand({...valid,target:{x:0,y:Infinity,z:0}}),/finite x\/y\/z/);
});

test("reference-driven authoring commands validate references and ordered stage gates",()=>{
 const create={op:"AUTHORING.PLAN.CREATE",planId:"knife-01",objectName:"Охотничий нож",objectType:"hand-authored-prop",referenceIds:["ref-front","ref-side"],units:"millimetres",coordinateFrame:{right:"+X",up:"+Y",forward:"+Z"}};
 assert.equal(validateWorldForgeCommand(create).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["AUTHORING.PLAN.CREATE"].mutates,true);
 assert.equal(validateWorldForgeCommand({op:"AUTHORING.PLAN.INSPECT"}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({...create,referenceIds:["same","same"]}),/unique saved reference IDs/);
 assert.throws(()=>validateWorldForgeCommand({...create,referenceIds:["only-one"]}),/2..20/);
 assert.throws(()=>validateWorldForgeCommand({...create,coordinateFrame:{right:"+X",up:"+Y",forward:"-Z"}}),/right-handed/);
 assert.equal(validateWorldForgeCommand({op:"AUTHORING.STAGE.COMPLETE",stage:"blockout",note:"Пропорции сверены по фото."}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"AUTHORING.STAGE.COMPLETE",stage:"details",note:"коротко"}),/meaningful note/);
 assert.throws(()=>validateWorldForgeCommand({op:"AUTHORING.STAGE.COMPLETE",stage:"invented",note:"This is long enough."}),/Unknown authoring stage/);
});

test("typed reference URL import is restricted to the two supplied Navaja photos",()=>{
 const playside={op:"AUTHORING.REFERENCES.IMPORT_URL",url:"https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/playside.png",name:"playside.png",referenceId:"navaja-playside",referenceUse:"Navaja v3 playside reference"};
 const backside={...playside,url:"https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/backside.png",name:"backside.png",referenceId:"navaja-backside"};
 assert.equal(validateWorldForgeCommand(playside).ok,true);
 assert.equal(validateWorldForgeCommand(backside).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[playside.op].mutates,true);
 assert.throws(()=>validateWorldForgeCommand({...playside,url:"https://example.com/playside.png"}),/allowlist/);
 assert.throws(()=>validateWorldForgeCommand({...playside,referenceId:"../unsafe"}),/safe deterministic/);
});

test("AUTHORING.REFERENCES.LIST exposes saved reference IDs without leaking image blobs",()=>{
 const command={op:"AUTHORING.REFERENCES.LIST"};
 assert.equal(validateWorldForgeCommand(command).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[command.op].mutates,false);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===command.op));
});


test("MIRROR_APPLY validates a bounded symmetry operation",()=>{
 const valid={op:"GEOMETRY.MIRROR_APPLY",target:"knife-half",axis:"x",offset:0,tolerance:0.00001,maxTriangles:80000,name:"knife symmetric"};
 assert.equal(validateWorldForgeCommand(valid).ok,true);
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["GEOMETRY.MIRROR_APPLY"].mutates,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command==="GEOMETRY.MIRROR_APPLY"));
 assert.throws(()=>validateWorldForgeCommand({...valid,axis:"w"}),/axis must be x\|y\|z/);
 assert.throws(()=>validateWorldForgeCommand({...valid,tolerance:0}),/tolerance/);
 assert.throws(()=>validateWorldForgeCommand({...valid,extra:true}),/does not accept field/);
});

test("GEOMETRY.INSET exposes a typed connected-region mode without changing the individual default",()=>{
 const individual={op:"GEOMETRY.INSET",target:"cube",faceIndices:[0,1],width:.05};
 assert.equal(validateWorldForgeCommand(individual).ok,true);
 assert.equal(validateWorldForgeCommand({...individual,mode:"region"}).ok,true);
 assert.equal(validateWorldForgeCommand({...individual,mode:"region",planarityTolerance:.0001}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({...individual,mode:"other"}),/mode must be individual or region/i);
 assert.throws(()=>validateWorldForgeCommand({...individual,mode:"region",faceIndices:[0]}),/at least two selected faces/i);
 assert.throws(()=>validateWorldForgeCommand({...individual,mode:"region",planarityTolerance:.5}),/planarityTolerance must be in/i);
});

test("scene graph and transaction commands are fully registered and strictly validated",()=>{
 const commands=[
  {op:"SCENE.INSPECT"},
  {op:"SCENE.OBJECT.CREATE",objectId:"assembly",name:"Assembly",parentId:null},
  {op:"SCENE.OBJECT.RENAME",objectId:"assembly",name:"Main assembly"},
  {op:"SCENE.OBJECT.REPARENT",objectId:"part",parentId:"assembly"},
  {op:"SCENE.OBJECT.TRANSFORM",objectId:"assembly",transform:{position:{x:1,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}},
  {op:"SCENE.OBJECT.DELETE",objectId:"empty"},
  {op:"SCENE.COMPONENT.ATTACH",componentId:"mesh-part",objectId:"part",type:"mesh",meshName:"authored_mesh"},
  {op:"SCENE.COMPONENT.DETACH",componentId:"mesh-part"},
  {op:"SCENE.DEPENDENCY.ADD",dependencyId:"part-needs-root",from:"part",to:"assembly",kind:"requires"},
  {op:"SCENE.DEPENDENCY.REMOVE",dependencyId:"part-needs-root"},
  {op:"SCENE.TRANSACTION.BEGIN",transactionId:"tx-1",label:"Build assembly"},
  {op:"SCENE.TRANSACTION.COMMIT",transactionId:"tx-1"},
  {op:"SCENE.TRANSACTION.ROLLBACK",transactionId:"tx-1"},
  {op:"SCENE.UNDO"},
  {op:"SCENE.REDO"}
 ];
 for(const command of commands){
  assert.equal(validateWorldForgeCommand(command).op,command.op);
  assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(item=>item.command===command.op));
  assert.equal(WORLDFORGE_COMMAND_CAPABILITIES[command.op].status,"implemented");
 }
 assert.throws(()=>validateWorldForgeCommand({op:"SCENE.OBJECT.CREATE",objectId:"bad/id",name:"Bad"}),/objectId and name/i);
 assert.throws(()=>validateWorldForgeCommand({op:"SCENE.OBJECT.TRANSFORM",objectId:"a",transform:{scale:{x:0,y:1,z:1}}}),/cannot contain zero/i);
 assert.throws(()=>validateWorldForgeCommand({op:"SCENE.COMPONENT.ATTACH",componentId:"c",objectId:"o",type:"mesh"}),/exact meshName/i);
 assert.throws(()=>validateWorldForgeCommand({op:"SCENE.TRANSACTION.COMMIT"}),/requires transactionId/i);
 assert.throws(()=>validateWorldForgeCommand({op:"SCENE.UNDO",force:true}),/does not accept field/i);
});
