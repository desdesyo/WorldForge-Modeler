// Builds the authored TEC-9 in the real blue Modeler, creates world/viewmodel
// variants from one geometry set, applies UV/PBR materials, and verifies GLB round-trip.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import {
  commands, TEC9_CLASSIC_MODEL_ID, TEC9_CLASSIC_NAME,
  TEC9_CLASSIC_ENVELOPE_MM, TEC9_CLASSIC_MATERIALS
} from "./classic-authoring.mjs";

const root=process.cwd();
const evidence=path.resolve("docs/evidence/tec9-classic");
const projects=path.resolve("engine/v2/generated/worldforge-projects");
const id=TEC9_CLASSIC_MODEL_ID;
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript",".js":"text/javascript",".json":"application/json"};
const server=createServer(async(req,res)=>{
  try{
    const file=path.resolve(root,"."+decodeURIComponent((req.url||"/").split("?")[0]));
    if(!file.startsWith(root+path.sep)) throw new Error("blocked");
    const body=await readFile(file);
    res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
    res.end(body);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(4177,"127.0.0.1",resolve));
const base="http://127.0.0.1:4177/engine/v2/worldforge-reference.html?view=editor&wfui=1.0";
const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
const roleBySignature=Object.fromEntries(Object.entries(TEC9_CLASSIC_MATERIALS).map(([role,spec])=>[JSON.stringify(spec),role]));
const materialAssignments=commands.map(command=>({name:command.name,role:roleBySignature[JSON.stringify(command.material)]}));
if(materialAssignments.some(item=>!item.role)) throw new Error("An authored mesh has no material role.");
const materialSpecs={
  steel:{baseColor:"#34393d",roughness:.42,metallic:.80,ao:.88,normal:.38,width:1024,seed:101,pattern:"metal"},
  edge:{baseColor:"#626a70",roughness:.32,metallic:.86,ao:.92,normal:.28,width:1024,seed:103,pattern:"metal"},
  darkSteel:{baseColor:"#1b2024",roughness:.52,metallic:.72,ao:.90,normal:.32,width:512,seed:107,pattern:"metal"},
  polymer:{baseColor:"#171b1e",roughness:.80,metallic:.02,ao:.86,normal:.82,width:1024,seed:109,pattern:"polymer"},
  rubber:{baseColor:"#090d10",roughness:.94,metallic:0,ao:.92,normal:1.0,width:1024,seed:113,pattern:"rubber"},
  recess:{baseColor:"#050708",roughness:.98,metallic:.01,ao:.94,normal:.12,width:512,seed:127,pattern:"none"},
  accent:{baseColor:"#858b8e",roughness:.50,metallic:.42,ao:.90,normal:.24,width:512,seed:131,pattern:"metal"}
};
const report={
  id,name:TEC9_CLASSIC_NAME,commandCount:commands.length,componentNames:commands.map(command=>command.name),
  envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,failures:[],runtimeExecuted:false,geometryAuditPassed:false,
  pbrApplied:false,projectSaved:false,projectReopened:false,rotationVerified:false,
  referenceVerificationPendingUser:true,visualReview:"pending-owner"
};
const decodeGlb=base64=>Buffer.from(base64||"","base64");
function inspectGlb(buffer){
  if(buffer.subarray(0,4).toString()!=="glTF") throw new Error("Invalid GLB header.");
  const jsonLength=buffer.readUInt32LE(12),json=JSON.parse(buffer.toString("utf8",20,20+jsonLength).trim());
  return {bytes:buffer.length,meshes:json.meshes?.length||0,nodes:json.nodes?.length||0,materials:json.materials?.length||0,textures:json.textures?.length||0,images:json.images?.length||0,accessors:json.accessors?.length||0};
}
try{
  await mkdir(evidence,{recursive:true});
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
  const pageErrors=[],consoleErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute && !!window.__WORLDFORGE_WORKSPACE__?.Babylon && !!window.__WORLDFORGE_REFERENCE__,null,{timeout:90000});
  const initial=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel?.id||null);
  if(initial) throw new Error("Refusing to overwrite an existing active model: "+initial);
  const run=async command=>{
    const result=await page.evaluate(value=>window.worldForgeCommandCenter.execute(value),command);
    if(!result||result.ok===false) throw new Error(command.op+" "+(command.name||"")+": "+JSON.stringify(result));
    return result;
  };
  const created=await run({op:"PROJECT.CREATE",modelId:id,name:TEC9_CLASSIC_NAME});
  if(created.modelId && created.modelId!==id) throw new Error("Modeler created a different project identity: "+JSON.stringify(created));

  // Complete the mandatory reference-first gates before any mesh is authored.
  let autopilot=await run({op:"AUTOPILOT.INSPECT"});
  report.autopilotBefore=autopilot;
  if(autopilot.currentStage==="method"){
    report.methodStage=await run({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
    autopilot=await run({op:"AUTOPILOT.INSPECT"});
  }
  if(autopilot.currentStage!=="references") throw new Error("Expected reference stage after method selection; got "+autopilot.currentStage);
  await run({op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-left"});
  await run({op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-right"});
  const referenceConfirmation=await run({op:"MFG.REFERENCE.CONFIRM"});
  if(referenceConfirmation.referenceCount<2) throw new Error("Both profile references were not confirmed.");
  const referenceAnalysis=await run({op:"REFERENCE.ANALYZE",observations:{
    "tec9-original-left":[
      "The forward section is a compact cylindrical shroud with a repeated circular perforation pattern.",
      "The upper receiver is a long, mostly straight rectangular metal shell with softened edge transitions.",
      "The lower frame forms a distinct downward-angled grip at the rear.",
      "The magazine hangs vertically below the forward half of the receiver, ahead of the grip.",
      "The trigger guard is a small open loop between the magazine well and grip."
    ],
    "tec9-original-right":[
      "The opposite profile preserves the same compact overall silhouette and horizontal upper receiver.",
      "The forward cylindrical shroud is visibly shorter than the receiver and has repeated round openings.",
      "The magazine remains forward of the angled pistol grip and extends below the frame.",
      "The rear grip has a broad textured polymer surface and a slanted heel.",
      "The upper receiver has simple raised sight silhouettes and a small top-mounted visual detail."
    ]
  }});
  const referenceAlignment=await run({op:"REFERENCE.ALIGN",lengthMm:318,axisMap:{length:"x",height:"y",width:"z"}});
  report.referenceConfirmation=referenceConfirmation;
  report.referenceAnalysis=referenceAnalysis;
  report.referenceAlignment=referenceAlignment;
  // Reference evidence may auto-complete the reference stage; only run the
  // stage action if the inspector still reports "references". Never run the
  // blockout action before a saved snapshot and user verification exist.
  report.referenceStage=await run({op:"AUTOPILOT.INSPECT"});
  if(report.referenceStage.currentStage==="references"){
    report.referenceStageAction=await run({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
    report.referenceStage=await run({op:"AUTOPILOT.INSPECT"});
  }
  if(report.referenceStage.currentStage!=="blockout") throw new Error("Reference gate did not advance to blockout: "+JSON.stringify(report.referenceStage));

  for(let i=0;i<commands.length;i++){
    const result=await run(commands[i]);
    if(result?.ok===false) throw new Error("Command "+(i+1)+" failed: "+commands[i].name);
  }
  report.runtimeExecuted=true;
  const audit=await run({op:"AUDIT.GEOMETRY",target:"all"});
  report.geometryAuditPassed=audit.passed===true;
  report.geometryAudit=audit;
  if(!report.geometryAuditPassed) throw new Error("Modeler geometry audit did not pass: "+JSON.stringify(audit));
  try{
    report.referenceSilhouetteCheck=await run({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});
  }catch(error){
    report.referenceSilhouetteError=error.message||String(error);
  }

  // UV0 and authored PBR texture set. The full six-chart MFG atlas remains a
  // later pipeline gate after blockout review; do not mislabel planar UV as final atlas.
  const pbr=await page.evaluate(async({assignments,specs})=>{
    const workspace=window.__WORLDFORGE_WORKSPACE__,B=workspace.Babylon,scene=workspace.scene,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot;
    const {createProceduralMaterial,createProceduralNormalTexture,ensureMeshUVs}=await import("./worldforge-material-authoring.mjs");
    const randomFor=seed=>{let state=seed>>>0;return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};};
    const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
    const materials={},textures=[];
    for(const [role,spec] of Object.entries(specs)){
      const built=createProceduralMaterial(B,scene,{
        preset:"custom",name:"TEC-9 · "+role,baseColor:spec.baseColor,
        roughness:spec.roughness,metallic:spec.metallic,ambientOcclusion:spec.ao,
        normalStrength:spec.normal,width:spec.width,height:spec.width,seed:spec.seed,detail:1.15,seamless:true
      });
      const random=randomFor(spec.seed+77),ctx=built.texture.getContext(),size=spec.width;
      if(spec.pattern==="metal"){
        for(let i=0;i<Math.floor(size*size/190);i++){
          const x=random()*size,y=random()*size,length=2+random()*Math.min(64,size*.12);
          ctx.strokeStyle=random()>.48?"rgba(205,214,220,"+(0.035+random()*.12)+")":"rgba(0,0,0,"+(0.025+random()*.09)+")";
          ctx.lineWidth=.35+random()*.8;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(Math.min(size,x+length),y+(random()-.5)*.8);ctx.stroke();
        }
      }else if(spec.pattern==="polymer"){
        for(let i=0;i<Math.floor(size*size/52);i++){
          ctx.fillStyle=random()>.5?"rgba(125,135,140,.09)":"rgba(0,0,0,.08)";
          const x=random()*size,y=random()*size;ctx.fillRect(x,y,.5+random()*1.1,.5+random()*1.1);
        }
      }else if(spec.pattern==="rubber"){
        for(let i=0;i<Math.floor(size*size/34);i++){
          ctx.fillStyle=random()>.5?"rgba(105,115,120,.16)":"rgba(0,0,0,.18)";
          const x=random()*size,y=random()*size;ctx.beginPath();ctx.arc(x,y,.45+random()*.75,0,Math.PI*2);ctx.fill();
        }
      }
      built.texture.update(false);
      const oldNormal=built.material.bumpTexture;
      const normal=createProceduralNormalTexture(B,scene,built.texture,{strength:spec.normal,name:"TEC-9 · "+role+" · authored normal"});
      if(oldNormal&&oldNormal!==normal)oldNormal.dispose();
      built.material.bumpTexture=normal;built.material.bumpTexture.level=1;
      const ormCtx=built.ormTexture.getContext(),orm=ormCtx.getImageData(0,0,size,size),pixels=orm.data;
      for(let i=0;i<pixels.length;i+=4){
        const variation=(random()-.5)*(spec.pattern==="metal"?24:12);
        pixels[i]=clamp(pixels[i]+variation*.25,0,255);
        pixels[i+1]=clamp(pixels[i+1]+variation,0,255);
      }
      ormCtx.putImageData(orm,0,0);built.ormTexture.update(false);
      materials[role]=built.material;
      textures.push({role,width:size,height:size,baseColor:spec.baseColor,roughness:spec.roughness,metallic:spec.metallic,ao:spec.ao,albedo:built.texture.name,normal:normal.name,orm:built.ormTexture.name});
    }
    const meshByName=new Map(root.getChildMeshes(false).map(mesh=>[mesh.name,mesh]));
    const roleCounts={},uvReports=[];
    for(const assignment of assignments){
      const mesh=meshByName.get(assignment.name);
      if(!mesh)throw new Error("Missing authored mesh for PBR assignment: "+assignment.name);
      const uv=ensureMeshUVs(B,mesh);
      mesh.material=materials[assignment.role];
      mesh.metadata={...(mesh.metadata||{}),worldForgeMaterialRole:assignment.role,worldForgeUV:{method:"dominant-axis-planar-provisional",generated:uv.generated,projectionAxes:uv.projectionAxes||null}};
      roleCounts[assignment.role]=(roleCounts[assignment.role]||0)+1;
      const uvData=mesh.getVerticesData(B.VertexBuffer.UVKind||"uv")||[],indices=mesh.getIndices()||[];
      let minU=Infinity,minV=Infinity,maxU=-Infinity,maxV=-Infinity,finite=true,outOfRange=0,degenerate=0;
      for(let i=0;i<uvData.length;i+=2){
        const u=uvData[i],v=uvData[i+1];finite=finite&&Number.isFinite(u)&&Number.isFinite(v);
        minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,v);maxV=Math.max(maxV,v);
        if(u<-.001||u>1.001||v<-.001||v>1.001)outOfRange++;
      }
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*2,b=indices[i+1]*2,c=indices[i+2]*2;
        const area=Math.abs((uvData[b]-uvData[a])*(uvData[c+1]-uvData[a+1])-(uvData[b+1]-uvData[a+1])*(uvData[c]-uvData[a]));
        if(!Number.isFinite(area)||area<1e-9)degenerate++;
      }
      uvReports.push({mesh:mesh.name,uvVertices:uvData.length/2,finite,outOfRange,degenerateTriangles:degenerate,coverage:[minU,minV,maxU,maxV]});
    }
    return {
      materialCount:Object.keys(materials).length,meshCount:assignments.length,roleCounts,textures,
      uvAudit:{meshCount:uvReports.length,meshesWithUV0:uvReports.filter(item=>item.uvVertices>0&&item.finite&&item.outOfRange===0).length,
        missingUV0:uvReports.filter(item=>!item.uvVertices).map(item=>item.mesh),
        outOfRange:uvReports.filter(item=>item.outOfRange).map(item=>item.mesh),
        degenerateUvTriangles:uvReports.reduce((sum,item)=>sum+item.degenerateTriangles,0),
        method:"dominant-axis planar UV0 (provisional); full MFG triangle atlas pending high-poly stage",
        reports:uvReports}
    };
  },{assignments:materialAssignments,specs:materialSpecs});
  report.pbrApplied=pbr.meshCount===commands.length&&pbr.materialCount===Object.keys(materialSpecs).length;
  report.materialCoverage=pbr.roleCounts;
  report.textures=pbr.textures;
  report.uvAudit=pbr.uvAudit;
  if(!report.pbrApplied) throw new Error("PBR material assignment did not cover every authored mesh.");

  // Put the authored world model and its matching first-person representation
  // side by side. The viewmodel preview uses the existing camera-rig convention.
  const variants=await page.evaluate(()=>{
    const B=window.__WORLDFORGE_WORKSPACE__.Babylon,scene=window.__WORLDFORGE_WORKSPACE__.scene,projectRoot=window.__WORLDFORGE_REFERENCE__.activeModelRoot;
    const sourceMeshes=projectRoot.getChildMeshes(false).filter(mesh=>mesh.metadata?.worldForgeMaterialRole);
    if(!sourceMeshes.length)throw new Error("No authored source meshes found for variant creation.");
    const worldRoot=new B.TransformNode("TEC-9 · WORLD MODEL",scene);worldRoot.parent=projectRoot;
    worldRoot.metadata={worldForge:{kind:"authored-variant-group",variant:"world"},worldForgeVariant:"world",lod:"LOD0",sourceGeometry:"classic-authoring"};
    for(const mesh of sourceMeshes){mesh.parent=worldRoot;mesh.metadata={...(mesh.metadata||{}),worldForgeVariant:"world"};}
    const viewRoot=new B.TransformNode("TEC-9 · VIEWMODEL PREVIEW",scene);viewRoot.parent=projectRoot;
    viewRoot.position.set(.42,0,0);viewRoot.rotation.y=Math.PI/2;viewRoot.scaling.setAll(1.3);
    const viewMeshes=[];
    for(const mesh of sourceMeshes){
      const clone=mesh.clone("VIEW | "+mesh.name,viewRoot);
      if(!clone)throw new Error("Could not clone viewmodel component: "+mesh.name);
      clone.metadata={...(clone.metadata||{}),worldForgeVariant:"viewmodel",sourceMesh:mesh.name};
      clone.metadata.worldForge={kind:"authored-component",variant:"viewmodel",sourceMesh:mesh.name};
      window.__WORLDFORGE_REFERENCE__.objects.push(clone);
      viewMeshes.push(clone);
    }
    const runtimeAttachment={parent:"camera",position:[.16,-.27,.68],rotation:[0,Math.PI/2,0],scale:1.3,forward:"+Z",up:"+Y",source:"CSS-Bot-Community engine/v2/weapon-viewmodel.mjs"};
    viewRoot.metadata={worldForge:{kind:"authored-variant-group",variant:"viewmodel"},worldForgeVariant:"viewmodel-preview",runtimeAttachment};
    projectRoot.metadata={...(projectRoot.metadata||{}),worldForge:{...(projectRoot.metadata?.worldForge||{}),variants:{
      world:{group:"TEC-9 · WORLD MODEL",meshCount:sourceMeshes.length},
      viewmodel:{group:"TEC-9 · VIEWMODEL PREVIEW",meshCount:viewMeshes.length,runtimeAttachment}
    }}};
    const triangles=meshes=>meshes.reduce((sum,mesh)=>sum+Math.floor((mesh.getTotalIndices()||0)/3),0);
    const bounds=node=>{const b=node.getHierarchyBoundingVectors(true);return {min:b.min.asArray(),max:b.max.asArray()};};
    return {worldMeshCount:sourceMeshes.length,viewmodelMeshCount:viewMeshes.length,worldTriangles:triangles(sourceMeshes),viewmodelTriangles:triangles(viewMeshes),worldBounds:bounds(worldRoot),viewmodelPreviewBounds:bounds(viewRoot),runtimeAttachment};
  });
  report.variants=variants;
  report.triangleBudgets={worldPass:variants.worldTriangles<=35000,viewmodelPass:variants.viewmodelTriangles<=45000};
  if(!report.triangleBudgets.worldPass||!report.triangleBudgets.viewmodelPass)throw new Error("World/viewmodel triangle budget exceeded: "+JSON.stringify(report.triangleBudgets));

  const camera=async(alpha,beta,radius,target={x:0,y:.065,z:0})=>{
    const result=await run({op:"VIEW.SET_CAMERA",alpha,beta,radius,target});
    if(result?.ok===false) throw new Error("Camera command failed: "+JSON.stringify(result));
    await page.waitForTimeout(700);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  const capture=async(name,alpha,beta,radius,target)=>{
    await camera(alpha,beta,radius,target);
    await page.locator("#view").screenshot({path:path.join(evidence,name+".png")});
  };
  const H=Math.PI/2;
  await page.evaluate(()=>{const root=window.__WORLDFORGE_REFERENCE__.activeModelRoot;root.getChildTransformNodes(false).find(node=>node.name==="TEC-9 · VIEWMODEL PREVIEW")?.setEnabled(false);});
  const views=[
    ["01-front-end",0,H,.42,{x:-.125,y:.09,z:0}],
    ["02-rear-end",Math.PI,H,.42,{x:.125,y:.09,z:0}],
    ["03-left-profile",H,H,.47,{x:0,y:.065,z:0}],
    ["04-right-profile",-H,H,.47,{x:0,y:.065,z:0}],
    ["05-top",-H,.18,.48,{x:0,y:.065,z:0}],
    ["06-underside",-H,2.85,.48,{x:0,y:.02,z:0}],
    ["07-front-left-three-quarter",-1.02,1.18,.48,{x:0,y:.065,z:0}],
    ["08-front-right-three-quarter",1.02,1.18,.48,{x:0,y:.065,z:0}],
    ["09-rear-left-three-quarter",2.25,1.18,.48,{x:0,y:.065,z:0}],
    ["10-rear-right-three-quarter",-2.25,1.18,.48,{x:0,y:.065,z:0}],
    ["11-front-shroud-detail",-1.05,1.25,.23,{x:-.115,y:.09,z:0}],
    ["12-upper-receiver-detail",-.95,1.22,.22,{x:.035,y:.095,z:0}],
    ["13-magazine-detail",-.95,1.30,.19,{x:-.035,y:-.02,z:0}],
    ["14-grip-trigger-detail",-.95,1.30,.18,{x:.095,y:-.005,z:0}]
  ];
  for(const [name,alpha,beta,radius,target] of views)await capture(name,alpha,beta,radius,target);
  await page.evaluate(()=>{const root=window.__WORLDFORGE_REFERENCE__.activeModelRoot;root.getChildTransformNodes(false).find(node=>node.name==="TEC-9 · VIEWMODEL PREVIEW")?.setEnabled(true);});
  await capture("15-world-viewmodel-side-by-side",-1.02,1.18,.86,{x:.21,y:.055,z:0});
  await capture("16-material-neutral-light",-1.02,1.18,.68,{x:.21,y:.055,z:0});

  await page.evaluate(()=>{
    const B=window.__WORLDFORGE_WORKSPACE__.Babylon,scene=window.__WORLDFORGE_WORKSPACE__.scene;
    const key=new B.DirectionalLight("TEC9 temporary contrast key",new B.Vector3(-.55,-1,-.45),scene);key.intensity=2.1;
    const fill=new B.HemisphericLight("TEC9 temporary contrast fill",new B.Vector3(0,1,0),scene);fill.intensity=.32;
    window.__TEC9_TEMP_LIGHTS__=[key,fill];
  });
  await capture("17-material-contrast-light",-1.02,1.18,.68,{x:.21,y:.055,z:0});
  await page.evaluate(()=>{for(const light of window.__TEC9_TEMP_LIGHTS__||[])light.dispose();delete window.__TEC9_TEMP_LIGHTS__;});
  report.temporaryLightsDisposed=true;

  // Make a 4×4 contact sheet: fourteen required views plus side-by-side and lighting review.
  const sheetNames=[...views.map(item=>item[0]),"15-world-viewmodel-side-by-side","17-material-contrast-light"];
  const dataUrls=await Promise.all(sheetNames.map(async name=>"data:image/png;base64,"+(await readFile(path.join(evidence,name+".png"))).toString("base64")));
  const sheet=await browser.newPage({viewport:{width:1600,height:1200}});
  await sheet.setContent('<html><body style="margin:0;background:#111"><canvas id="sheet" width="1600" height="1200"></canvas></body></html>');
  await sheet.evaluate(async sources=>{
    const canvas=document.getElementById("sheet"),ctx=canvas.getContext("2d"),cellW=400,cellH=300;
    ctx.fillStyle="#111";ctx.fillRect(0,0,canvas.width,canvas.height);
    for(let i=0;i<sources.length;i++){
      const image=new Image();image.src=sources[i];await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
      const x=(i%4)*cellW,y=Math.floor(i/4)*cellH,scale=Math.min(cellW/image.width,cellH/image.height),w=image.width*scale,h=image.height*scale;
      ctx.drawImage(image,x+(cellW-w)/2,y+(cellH-h)/2,w,h);
    }
  },dataUrls);
  await sheet.locator("#sheet").screenshot({path:path.join(evidence,"contact-sheet-4x4.png")});
  await sheet.close();

  // Export clean world and viewmodel variants from the same editable source set.
  // The Modeler GLB exporter explicitly includes the shared objects array and
  // TransformNodes carrying metadata.worldForge, so scope both for each export.
  const worldRootName="TEC-9 · WORLD MODEL",viewRootName="TEC-9 · VIEWMODEL PREVIEW";
  const exportVariant=async variant=>page.evaluate(async({variant,worldRootName,viewRootName})=>{
    const refs=window.__WORLDFORGE_REFERENCE__,root=refs.activeModelRoot;
    const world=root.getChildTransformNodes(false).find(node=>node.name===worldRootName);
    const view=root.getChildTransformNodes(false).find(node=>node.name===viewRootName);
    const allObjects=[...refs.objects];
    const worldMeta={...(world.metadata||{}),worldForge:{...(world.metadata?.worldForge||{})}};
    const viewMeta={...(view.metadata||{}),worldForge:{...(view.metadata?.worldForge||{})}};
    const worldMeshes=world.getChildMeshes(false),viewMeshes=view.getChildMeshes(false);
    try{
      refs.objects.splice(0,refs.objects.length,...(variant==="world"?worldMeshes:viewMeshes));
      if(variant==="world")delete view.metadata.worldForge;
      else delete world.metadata.worldForge;
      if(variant==="viewmodel"){view.position.set(0,0,0);view.rotation.set(0,0,0);view.scaling.setAll(1);}
      return await refs.exportGLBBase64();
    }finally{
      refs.objects.splice(0,refs.objects.length,...allObjects);
      world.metadata=worldMeta;view.metadata=viewMeta;
      if(variant==="viewmodel"){view.position.set(.42,0,0);view.rotation.set(0,Math.PI/2,0);view.scaling.setAll(1.3);}
    }
  },{variant,worldRootName,viewRootName});
  const worldExport=await exportVariant("world");
  const worldGlb=decodeGlb(worldExport.base64),worldGlbInfo=inspectGlb(worldGlb);
  const viewExport=await exportVariant("viewmodel");
  const viewGlb=decodeGlb(viewExport.base64),viewGlbInfo=inspectGlb(viewGlb);
  if(worldGlbInfo.meshes!==variants.worldMeshCount)throw new Error("World GLB mesh count mismatch: "+JSON.stringify({expected:variants.worldMeshCount,actual:worldGlbInfo.meshes}));
  if(viewGlbInfo.meshes!==variants.viewmodelMeshCount)throw new Error("Viewmodel GLB mesh count mismatch: "+JSON.stringify({expected:variants.viewmodelMeshCount,actual:viewGlbInfo.meshes}));
  const saved=await run({op:"PROJECT.SAVE"});
  const glb=decodeGlb(saved.glb?.base64),combinedGlbInfo=inspectGlb(glb);
  if(combinedGlbInfo.meshes!==variants.worldMeshCount+variants.viewmodelMeshCount)throw new Error("Combined editable project GLB mesh count mismatch: "+JSON.stringify({expected:variants.worldMeshCount+variants.viewmodelMeshCount,actual:combinedGlbInfo.meshes}));
  report.exports={world:worldGlbInfo,viewmodel:viewGlbInfo,combined:combinedGlbInfo,worldMeshCountMatches:true,viewmodelMeshCountMatches:true};
  report.glbBytes=glb.length;
  report.savedModelId=saved.modelId;
  report.projectSaved=true;

  // Verify GLB round-trip in a fresh editor session using the typed importer.
  const roundtrip=await browser.newPage({viewport:{width:1200,height:800}});
  const rtErrors=[];roundtrip.on("pageerror",error=>rtErrors.push(error.message));
  await roundtrip.goto(base,{waitUntil:"domcontentloaded",timeout:90000});
  await roundtrip.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute,null,{timeout:90000});
  const imported=await roundtrip.evaluate(async({base64,name,metadata})=>window.worldForgeCommandCenter.execute({op:"PROJECT.IMPORT_GLB",base64,name,metadata}),{
    base64:glb.toString("base64"),name:TEC9_CLASSIC_NAME+" · GLB round-trip",
    metadata:{modelId:id+"-roundtrip",displayName:TEC9_CLASSIC_NAME+" · GLB round-trip"}
  });
  if(!imported?.ok)throw new Error("PROJECT.IMPORT_GLB failed: "+JSON.stringify(imported));
  const rtInspect=await roundtrip.evaluate(()=>window.worldForgeCommandCenter.execute({op:"MODEL.INSPECT"}));
  const rtAudit=await roundtrip.evaluate(()=>window.worldForgeCommandCenter.execute({op:"AUDIT.GEOMETRY",target:"all"}));
  const rtMaterial=await roundtrip.evaluate(()=>{
    const root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,meshes=root.getChildMeshes(false);
    return {meshCount:meshes.length,withAlbedo:meshes.filter(mesh=>mesh.material?.albedoTexture).length,
      withNormal:meshes.filter(mesh=>mesh.material?.bumpTexture).length,withOrm:meshes.filter(mesh=>mesh.material?.metallicTexture).length};
  });
  const rtMeshCount=rtInspect?.meshes?.length??rtMaterial.meshCount;
  report.roundtrip={importedModelId:imported.modelId,meshCount:rtMeshCount,triangleCount:rtInspect?.meshes?.reduce((sum,item)=>sum+(item.triangles||0),0)||0,
    geometryAuditPassed:rtAudit?.passed===true,materials:rtMaterial,pageErrors:rtErrors};
  if(!report.roundtrip.geometryAuditPassed||rtMeshCount!==combinedGlbInfo.meshes)throw new Error("GLB round-trip did not preserve mesh count/geometry: "+JSON.stringify(report.roundtrip));
  await roundtrip.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:-.85,beta:1.2,radius:.9,target:{x:.21,y:.055,z:0}}));
  await roundtrip.waitForTimeout(700);
  await roundtrip.locator("#view").screenshot({path:path.join(evidence,"18-glb-roundtrip.png")});
  report.roundtripPassed=true;
  await roundtrip.close();

  const now=new Date().toISOString();
  const runtimeAttachment={parent:"camera",position:[.16,-.27,.68],rotation:[0,Math.PI/2,0],scale:1.3,forward:"+Z",up:"+Y",source:"CSS-Bot-Community engine/v2/weapon-viewmodel.mjs"};
  const metadata={
    schema:"solo.worldforge.shared-project/v1",id,name:TEC9_CLASSIC_NAME,modelId:id,version:1,
    createdAt:now,updatedAt:now,asset:"model.glb",
    metadata:{
      modelName:TEC9_CLASSIC_NAME,modelId:id,meshCount:combinedGlbInfo.meshes,
      worldComponentCount:variants.worldMeshCount,viewmodelComponentCount:variants.viewmodelMeshCount,
      worldTriangles:variants.worldTriangles,viewmodelTriangles:variants.viewmodelTriangles,
      componentNames:commands.map(command=>command.name),
      envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,visualOnly:true,functional:false,
      source:"fresh authored command package; no legacy TEC-9 or AK-74 geometry",
      materialCoverage:pbr.roleCounts,textures:pbr.textures,uvAudit:pbr.uvAudit,
      runtimeAttachment,variants,
      mfgEvidence:{referenceConfirmation,referenceAnalysis,referenceAlignment,referenceSilhouetteCheck:report.referenceSilhouetteCheck||null,
        currentStage:"blockout",referenceVerificationPendingUser:true},
      geometryChangedOnlyThroughTypedCommands:true,visualAcceptance:"pending-owner",
      fullMfgAtlasUnwrap:"pending blockout visual review"
    }
  };
  const directory=path.join(projects,id);
  await mkdir(path.join(directory,"versions"),{recursive:true});
  await mkdir(path.join(directory,"exports"),{recursive:true});
  for(const [file,body] of [
    ["model.glb",glb],["versions/v0001.glb",glb],
    ["exports/world.glb",worldGlb],["exports/viewmodel.glb",viewGlb],
    ["exports/viewmodel.json",JSON.stringify({schema:"solo.worldforge.viewmodel/v1",id:"tec9-classic-viewmodel-01",sourceModelId:id,glb:"./viewmodel.glb",runtimeAttachment},null,2)+"\n"],
    ["metadata.json",JSON.stringify(metadata,null,2)+"\n"],
    ["versions/v0001.json",JSON.stringify(metadata,null,2)+"\n"]
  ]) await writeFile(path.join(directory,file),body);
  const indexFile=path.join(projects,"index.json");
  const index=JSON.parse(await readFile(indexFile,"utf8"));
  index.projects=[{id,name:TEC9_CLASSIC_NAME,modelId:id,version:1,updatedAt:now,asset:"./"+id+"/model.glb"},...index.projects.filter(project=>project.id!==id)];
  await writeFile(indexFile,JSON.stringify(index,null,2)+"\n");

  // Reopen the exact shared project in the full editable Modeler on a phone viewport.
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  phone.on("pageerror",error=>pageErrors.push(error.message));
  await phone.route("https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**",async route=>{
    const relative=new URL(route.request().url()).pathname.split("/main/")[1];
    try{await route.fulfill({body:await readFile(path.join(root,decodeURIComponent(relative))),headers:{"access-control-allow-origin":"*"}});}
    catch{await route.fulfill({status:404});}
  });
  await phone.goto(base+"&editProject="+id,{waitUntil:"domcontentloaded",timeout:90000});
  await phone.waitForFunction(projectId=>window.__WORLDFORGE_WORKSPACE__?.activeModel?.id==="shared:"+projectId &&
    window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount>0,id,{timeout:90000});
  report.projectReopened=true;
  report.reopenedMeshCount=await phone.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount);
  const beforeAlpha=await phone.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.scene.activeCamera?.alpha??null);
  const rotated=await phone.evaluate(async()=>{
    const result=await window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:-.65,beta:1.2,radius:.9,target:{x:.21,y:.055,z:0}});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {ok:result?.ok!==false,result,alpha:window.__WORLDFORGE_WORKSPACE__.scene.activeCamera?.alpha??null};
  });
  if(!rotated.ok||!Number.isFinite(rotated.alpha)||rotated.alpha===beforeAlpha)throw new Error("Saved project reopened but viewer rotation was not verified: "+JSON.stringify({beforeAlpha,rotated}));
  report.rotationVerified=true;
  await phone.waitForTimeout(900);
  await phone.screenshot({path:path.join(evidence,"19-phone-editor-rotated.png")});
  await phone.setViewportSize({width:844,height:390});
  await phone.waitForTimeout(700);
  await phone.screenshot({path:path.join(evidence,"20-phone-editor-landscape.png")});
  report.pageErrors=pageErrors;
  report.consoleErrors=consoleErrors;
  if(pageErrors.length) report.failures.push({pageErrors});
}catch(error){
  report.failures.push(error.stack||String(error));
}finally{
  await writeFile(path.join(evidence,"report.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));
  await browser.close();
  server.close();
}
if(report.failures.length) process.exit(1);
