// TEC-9 classic authoring build. All Modeler mutations go through typed commands; never access Babylon scene directly. References are locally imported; camera framing uses authored meshes only.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import {
  commands,
  TEC9_CLASSIC_MODEL_ID, TEC9_CLASSIC_NAME,
  TEC9_CLASSIC_VIEWMODEL_MODEL_ID, TEC9_CLASSIC_VIEWMODEL_NAME,
  TEC9_CLASSIC_ENVELOPE_MM, TEC9_CLASSIC_MATERIALS
} from "./classic-authoring.mjs";

const root=process.cwd();
const evidence=path.resolve("docs/evidence/tec9-classic");
const projects=path.resolve("engine/v2/generated/worldforge-projects");
const referenceTemp=path.join(evidence,"references");
const base="http://127.0.0.1:4177/engine/v2/worldforge-reference.html?view=editor&wfui=1.0";
const referenceSources=[
  {id:"tec9-original-left",url:"https://cdn.rockislandauction.com/dev_cdn/2025/417.jpg",referer:"https://www.rockislandauction.com/detail/2025/417/intratec-tec9-semiautomatic-pistol-with-accessories",file:"TEC9_original_left_profile_reference.jpg",input:"#mfgLocalLeftReference"},
  {id:"tec9-original-right",url:"https://cdn.rockislandauction.com/dev_cdn/2025/thumbs/417-1.jpg?cachebust=2019-09-19T17%3A05%3A53.000Z",referer:"https://www.rockislandauction.com/detail/2025/417/intratec-tec9-semiautomatic-pistol-with-accessories",file:"TEC9_original_right_profile_reference.jpg",input:"#mfgLocalRightReference"}
];
const observations={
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
};
const materialRoleBySignature=Object.fromEntries(Object.entries(TEC9_CLASSIC_MATERIALS).map(([role,spec])=>[JSON.stringify(spec),role]));
const materialCoverage=commands.reduce((out,command)=>{
  const role=materialRoleBySignature[JSON.stringify(command.material)]||"unknown";
  out[role]=(out[role]||0)+1;return out;
},{});
const uvSummary={
  componentsWithUV0:commands.filter(command=>Array.isArray(command.uvs)&&command.uvs.length===command.positions.length/3*2).length,
  totalUvVertices:commands.reduce((sum,command)=>sum+(command.uvs?.length||0)/2,0),
  method:"dominant-axis planar UV0 provisional; full MFG triangle atlas pending owner blockout review"
};
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript",".js":"text/javascript",".json":"application/json"};
const server=createServer(async(req,res)=>{
  try{
    const file=path.resolve(root,"."+decodeURIComponent((req.url||"/").split("?")[0]));
    if(!file.startsWith(root+path.sep))throw new Error("blocked");
    const body=await readFile(file);
    res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
    res.end(body);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(4177,"127.0.0.1",resolve));
const browser=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
const report={
  world:{id:TEC9_CLASSIC_MODEL_ID,name:TEC9_CLASSIC_NAME},
  viewmodel:{id:TEC9_CLASSIC_VIEWMODEL_MODEL_ID,name:TEC9_CLASSIC_VIEWMODEL_NAME},
  commandCount:commands.length,componentNames:commands.map(command=>command.name),
  envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,materialCoverage,uvSummary,
  failures:[],visualReview:"pending-owner",referenceVerificationPendingUser:true,
  mfgStage:"blockout",fullMfgAtlasUnwrap:"pending owner visual review"
};
function inspectGlb(buffer){
  if(buffer.subarray(0,4).toString()!=="glTF")throw new Error("Invalid GLB header.");
  const length=buffer.readUInt32LE(12);
  const json=JSON.parse(buffer.toString("utf8",20,20+length).trim());
  return {bytes:buffer.length,meshes:json.meshes?.length||0,nodes:json.nodes?.length||0,materials:json.materials?.length||0,textures:json.textures?.length||0,images:json.images?.length||0,accessors:json.accessors?.length||0};
}
async function openModelerPage(context,errors,consoleErrors){
  const page=await context.newPage();
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute,null,{timeout:90000});
  const run=async command=>{
    const result=await page.evaluate(value=>window.worldForgeCommandCenter.execute(value),command);
    if(!result||result.ok===false)throw new Error(command.op+" "+(command.name||"")+": "+JSON.stringify(result));
    return result;
  };
  return {page,run};
}
async function prepareReferenceFiles(context){
  await mkdir(referenceTemp,{recursive:true});
  const prepared=[];
  for(const reference of referenceSources){
    const refPage=await context.newPage();
    try{
      const response=await refPage.goto(reference.url,{
        waitUntil:"load",timeout:60000,
        referer:reference.referer
      });
      const responseInfo={status:response?.status()??null,finalUrl:response?.url()||reference.url,contentType:response?.headers?.()["content-type"]||""};
      if(responseInfo.status!==null&&responseInfo.status>=400)throw new Error("TEC-9 reference server returned HTTP "+responseInfo.status+" for "+reference.id);
      await refPage.waitForFunction(()=>document.images.length>0&&document.images[0].complete&&document.images[0].naturalWidth>0,null,{timeout:15000});
      const image=await refPage.evaluate(()=>{
        const img=document.images[0],naturalWidth=img.naturalWidth,naturalHeight=img.naturalHeight;
        const maxEdge=1600,scale=Math.min(1,maxEdge/Math.max(naturalWidth,naturalHeight));
        const width=Math.max(1,Math.round(naturalWidth*scale)),height=Math.max(1,Math.round(naturalHeight*scale));
        const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
        const context=canvas.getContext("2d");context.drawImage(img,0,0,width,height);
        return {naturalWidth,naturalHeight,width,height,dataUrl:canvas.toDataURL("image/jpeg",.9)};
      });
      const file=path.join(referenceTemp,reference.file);
      const bytes=Buffer.from(image.dataUrl.split(",")[1],"base64");
      if(bytes.length>14*1024*1024)throw new Error("Reference image exceeds safe upload size: "+reference.id);
      await writeFile(file,bytes);
      await refPage.screenshot({path:path.join(evidence,"reference-source-"+reference.id+".png")});
      prepared.push({...reference,filePath:file,responseInfo,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,width:image.width,height:image.height,bytes:bytes.length});
    }finally{await refPage.close();}
  }
  return prepared;
}
async function prepareProject(page,run,modelId,name,referenceFiles,alignment={lengthMm:318,axisMap:{length:"x",height:"y",width:"z"}}){
  const created=await run({op:"PROJECT.CREATE",modelId,name});
  if(created.modelId&&created.modelId!==modelId)throw new Error("Unexpected project identity: "+JSON.stringify(created));
  const initial=await run({op:"AUTOPILOT.INSPECT"});
  if(initial.currentStage!=="method")throw new Error("New TEC-9 project must begin at MFG method selection, got "+initial.currentStage);
  const method=await run({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
  if(method.currentStage!=="references")throw new Error("MFG method stage did not advance to references: "+JSON.stringify(method));
  for(const reference of referenceFiles)await run({op:"MFG.REFERENCE.IMPORT",viewId:reference.id});
  for(const reference of referenceFiles){
    await page.locator(reference.input).setInputFiles(reference.filePath);
    await page.waitForFunction(viewId=>{
      const refs=window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls||[];
      return refs.some(item=>item.id===viewId&&item.localReferenceId);
    },reference.id,{timeout:30000});
  }
  await page.waitForFunction(()=>{
    const refs=window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls||[];
    return refs.filter(item=>item.localReferenceId).length===2;
  },null,{timeout:45000});
  const referenceConfirmation=await run({op:"MFG.REFERENCE.CONFIRM"});
  const referenceAnalysis=await run({op:"REFERENCE.ANALYZE",observations});
  const referenceAlignment=await run({op:"REFERENCE.ALIGN",...alignment});
  // Reference analysis/alignment complete the reference stage and expose Blockout.
  // Do not run AUTOPILOT.RUN_CURRENT_STAGE here: that requires the owner's exact-geometry approval.
  const autopilotAtBlockout=await run({op:"AUTOPILOT.INSPECT"});
  if(autopilotAtBlockout.currentStage!=="blockout")throw new Error("Reference-first MFG workflow did not enter Blockout: "+JSON.stringify(autopilotAtBlockout));
  return {referenceConfirmation,referenceAnalysis,referenceAlignment,autopilotAtBlockout};
}
async function createGeometry(run,commandList){
  for(const command of commandList)await run(command);
  const inspection=await run({op:"MODEL.INSPECT"});
  const geometryAudit=await run({op:"AUDIT.GEOMETRY",target:"all"});
  if(geometryAudit.passed!==true)throw new Error("AUDIT.GEOMETRY failed: "+JSON.stringify(geometryAudit));
  return {inspection,geometryAudit};
}
async function captureView(page,run,folder,name,alpha,beta,radius,target){
  const cameraResult=await run({op:"VIEW.SET_CAMERA",alpha,beta,radius,target});
  await page.waitForTimeout(700);
  await page.locator("#view").screenshot({path:path.join(folder,name+".png")});
  return cameraResult.camera||null;
}
async function saveProject(run,folder,modelId,name,stats,setup,extraMetadata={}){
  const saved=await run({op:"PROJECT.SAVE"});
  const glb=Buffer.from(saved.glb?.base64||"","base64");
  const glbInfo=inspectGlb(glb);
  if(!glbInfo.meshes)throw new Error("PROJECT.SAVE returned an empty GLB for "+modelId);
  const now=new Date().toISOString();
  const metadata={
    schema:"solo.worldforge.shared-project/v1",id:modelId,name,modelId,version:1,
    createdAt:now,updatedAt:now,asset:"model.glb",
    metadata:{
      modelName:name,modelId,meshCount:glbInfo.meshes,componentCount:stats.componentCount,
      triangleCount:stats.triangleCount,vertexCount:stats.vertexCount,
      envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,visualOnly:true,functional:false,
      source:"new clean-scene authored typed-command package; no legacy TEC-9 or AK-74 geometry",
      materialCoverage,uvSummary,referenceConfirmation:setup.referenceConfirmation,
      referenceAnalysis:setup.referenceAnalysis,referenceAlignment:setup.referenceAlignment,
      referenceSilhouetteCheck:extraMetadata.referenceSilhouetteCheck||null,
      mfgStage:"blockout",referenceVerificationPendingUser:true,
      visualAcceptance:"pending-owner",fullMfgAtlasUnwrap:"pending owner visual review",
      ...extraMetadata
    }
  };
  const directory=path.join(projects,modelId);
  await mkdir(path.join(directory,"versions"),{recursive:true});
  await writeFile(path.join(directory,"model.glb"),glb);
  await writeFile(path.join(directory,"versions/v0001.glb"),glb);
  await writeFile(path.join(directory,"metadata.json"),JSON.stringify(metadata,null,2)+"\n");
  await writeFile(path.join(directory,"versions/v0001.json"),JSON.stringify(metadata,null,2)+"\n");
  return {saved,glb,glbInfo,metadata,directory};
}
async function roundtripProject(context,errors,modelId,name,glb,expectedMeshes,evidenceName){
  const {page,run}=await openModelerPage(context,errors,report.consoleErrors);
  const imported=await run({op:"PROJECT.IMPORT_GLB",base64:glb.toString("base64"),name:name+" · GLB round-trip",metadata:{modelId:modelId+"-roundtrip",displayName:name+" · GLB round-trip"}});
  const inspection=await run({op:"MODEL.INSPECT"});
  const audit=await run({op:"AUDIT.GEOMETRY",target:"all"});
  const meshCount=inspection.meshes?.length??inspection.meshCount??0;
  if(audit.passed!==true||meshCount!==expectedMeshes)throw new Error("GLB round-trip failed for "+modelId+": "+JSON.stringify({imported,meshCount,expectedMeshes,audit}));
  await run({op:"VIEW.SET_CAMERA",alpha:-.85,beta:1.2,radius:.9,target:{x:0,y:.06,z:0}});
  await page.waitForTimeout(600);
  await page.locator("#view").screenshot({path:path.join(evidence,evidenceName)});
  return {importedModelId:imported.modelId,meshCount,triangleCount:audit.reports?.reduce((sum,item)=>sum+item.triangles,0)||0,geometryAuditPassed:audit.passed===true};
}
const pageErrors=[],consoleErrors=[];
try{
  await mkdir(evidence,{recursive:true});
  await mkdir(projects,{recursive:true});
  const referenceContext=await browser.newContext();
  report.referenceFiles=await prepareReferenceFiles(referenceContext);
  await referenceContext.close();
  const context=await browser.newContext({viewport:{width:1600,height:1000}});
  report.consoleErrors=consoleErrors;

  // WORLD MODEL — reference silhouette gate is measured before any other variant exists.
  const worldSession=await openModelerPage(context,pageErrors,consoleErrors);
  const worldSetup=await prepareProject(worldSession.page,worldSession.run,TEC9_CLASSIC_MODEL_ID,TEC9_CLASSIC_NAME,report.referenceFiles);
  const worldBuild=await createGeometry(worldSession.run,commands);
  let silhouette=null,silhouetteError=null;
  try{silhouette=await worldSession.run({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});}
  catch(error){silhouetteError=error.message||String(error);}
  report.world.referenceSetup=worldSetup;
  report.world.geometryAuditPassed=worldBuild.geometryAudit.passed===true;
  report.world.componentCount=worldBuild.geometryAudit.reports?.length??commands.length;
  report.world.triangleCount=worldBuild.geometryAudit.reports?.reduce((sum,item)=>sum+item.triangles,0)||0;
  report.world.vertexCount=worldBuild.geometryAudit.reports?.reduce((sum,item)=>sum+item.vertices,0)||0;
  report.world.geometryAudit=worldBuild.geometryAudit;
  report.world.referenceSilhouetteCheck=silhouette;
  report.world.referenceSilhouetteError=silhouetteError;
  report.world.modelInspection=worldBuild.inspection;
  try{
    const debug=await worldSession.page.evaluate(()=>{
      const png=canvas=>{try{return canvas?.toDataURL?.("image/png")||null;}catch{return null;}};
      return {
        diagnostic:png(document.getElementById("mfgSilhouetteDiagnostic")),
        left:window.__TEC9_LAST_SILHOUETTE_DATA_URLS__?.["tec9-original-left"]||null,
        right:window.__TEC9_LAST_SILHOUETTE_DATA_URLS__?.["tec9-original-right"]||null
      };
    });
    for(const [name,data] of [["silhouette-diagnostic.png",debug.diagnostic],["silhouette-left-used.png",debug.left],["silhouette-right-used.png",debug.right]]){
      if(data?.startsWith("data:image/png;base64,"))await writeFile(path.join(evidence,name),Buffer.from(data.split(",")[1],"base64"));
    }
  }catch(error){report.world.silhouetteEvidenceError=error.message||String(error);}

  const H=Math.PI/2;
  const worldViews=[
    ["01-front-end",0,H,.42,{x:-.125,y:.09,z:0}],
    ["02-rear-end",Math.PI,H,.42,{x:.125,y:.09,z:0}],
    ["03-left-profile",H,H,.47,{x:0,y:.065,z:0}],
    ["04-right-profile",3*H,H,.47,{x:0,y:.065,z:0}],
    ["05-top",-H,.18,.48,{x:0,y:.065,z:0}],
    ["06-underside",-H,2.85,.48,{x:0,y:.02,z:0}],
    ["07-front-left-three-quarter",2*Math.PI-1.02,1.18,.48,{x:0,y:.065,z:0}],
    ["08-front-right-three-quarter",1.02,1.18,.48,{x:0,y:.065,z:0}],
    ["09-rear-left-three-quarter",2.25,1.18,.48,{x:0,y:.065,z:0}],
    ["10-rear-right-three-quarter",2*Math.PI-2.25,1.18,.48,{x:0,y:.065,z:0}],
    ["11-front-shroud-detail",2*Math.PI-1.05,1.25,.23,{x:-.115,y:.09,z:0}],
    ["12-upper-receiver-detail",2*Math.PI-.95,1.22,.22,{x:.035,y:.095,z:0}],
    ["13-magazine-detail",2*Math.PI-.95,1.30,.2,{x:-.035,y:-.02,z:0}],
    ["14-grip-trigger-detail",2*Math.PI-.95,1.30,.2,{x:.095,y:-.005,z:0}]
  ];
  report.world.cameraViews=[];
  for(const [name,alpha,beta,radius,target] of worldViews){
    const camera=await captureView(worldSession.page,worldSession.run,evidence,name,alpha,beta,radius,target);
    report.world.cameraViews.push({name,requested:{alpha,beta,radius,target},actual:camera});
  }
  const worldStats={componentCount:report.world.componentCount,triangleCount:report.world.triangleCount,vertexCount:report.world.vertexCount};
  const worldSaved=await saveProject(worldSession.run,evidence,TEC9_CLASSIC_MODEL_ID,TEC9_CLASSIC_NAME,worldStats,worldSetup,{
    referenceSilhouetteCheck:silhouette,
    referenceSilhouetteError:silhouetteError,
    uv0Status:"provisional UV0 provided in every GEOMETRY.CREATE_MESH typed command; atlas unwrap pending"
  });
  report.world.glb=worldSaved.glbInfo;
  report.world.projectSaved=true;
  report.world.roundtrip=await roundtripProject(context,pageErrors,TEC9_CLASSIC_MODEL_ID,TEC9_CLASSIC_NAME,worldSaved.glb,worldSaved.glbInfo.meshes,"15-world-glb-roundtrip.png");

  // VIEWMODEL — a second editable project from the same reference-approved geometry.
  // The FPS rotation and scale live in the runtime manifest, not baked into the GLB.
  const viewSession=await openModelerPage(context,pageErrors,consoleErrors);
  const viewSetup=await prepareProject(viewSession.page,viewSession.run,TEC9_CLASSIC_VIEWMODEL_MODEL_ID,TEC9_CLASSIC_VIEWMODEL_NAME,report.referenceFiles);
  const viewBuild=await createGeometry(viewSession.run,commands);
  const viewSilhouette=await viewSession.run({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});
  report.viewmodel.referenceSetup=viewSetup;
  report.viewmodel.referenceSilhouetteCheck=viewSilhouette;
  report.viewmodel.geometryAuditPassed=viewBuild.geometryAudit.passed===true;
  report.viewmodel.componentCount=viewBuild.geometryAudit.reports?.length??commands.length;
  report.viewmodel.triangleCount=viewBuild.geometryAudit.reports?.reduce((sum,item)=>sum+item.triangles,0)||0;
  report.viewmodel.vertexCount=viewBuild.geometryAudit.reports?.reduce((sum,item)=>sum+item.vertices,0)||0;
  report.viewmodel.geometryAudit=viewBuild.geometryAudit;
  report.viewmodel.modelInspection=viewBuild.inspection;
  const viewViews=[
    ["16-viewmodel-profile",3*H,H,.48,{x:0,y:.06,z:0}],
    ["17-viewmodel-muzzle",0,H,.42,{x:-.15,y:.09,z:0}],
    ["18-viewmodel-three-quarter",2*Math.PI-.72,1.18,.52,{x:0,y:.06,z:0}]
  ];
  report.viewmodel.cameraViews=[];
  for(const [name,alpha,beta,radius,target] of viewViews){
    const camera=await captureView(viewSession.page,viewSession.run,evidence,name,alpha,beta,radius,target);
    report.viewmodel.cameraViews.push({name,requested:{alpha,beta,radius,target},actual:camera});
  }
  const viewStats={componentCount:report.viewmodel.componentCount,triangleCount:report.viewmodel.triangleCount,vertexCount:report.viewmodel.vertexCount};
  const runtimeAttachment={parent:"camera",position:[.16,-.27,.68],rotation:[0,Math.PI/2,0],rotationDegrees:[0,90,0],scale:1.3,forward:"+Z",up:"+Y",
    geometryTransform:{rotationYDegrees:90,uniformScale:1.3,appliedAtRuntime:true},
    geometryOrientation:"world X-longitudinal; runtime rotates +90 degrees around Y to camera-forward +Z",
    source:"CSS-Bot-Community engine/v2/weapon-viewmodel.mjs"};
  const viewSaved=await saveProject(viewSession.run,evidence,TEC9_CLASSIC_VIEWMODEL_MODEL_ID,TEC9_CLASSIC_VIEWMODEL_NAME,viewStats,viewSetup,{
    sourceModelId:TEC9_CLASSIC_MODEL_ID,runtimeAttachment,
    uv0Status:"provisional UV0 provided in every typed mesh command; atlas unwrap pending"
  });
  const weaponPackManifest={version:1,weapons:[{id:"tec9-classic",file:"model.glb",
    transform:{position:runtimeAttachment.position,rotation:runtimeAttachment.rotation,scale:runtimeAttachment.scale}}]};
  await writeFile(path.join(viewSaved.directory,"manifest.json"),JSON.stringify(weaponPackManifest,null,2)+"\\n");
  report.viewmodel.weaponPackManifest=weaponPackManifest;
  report.viewmodel.glb=viewSaved.glbInfo;
  report.viewmodel.runtimeAttachment=runtimeAttachment;
  report.viewmodel.projectSaved=true;
  report.viewmodel.roundtrip=await roundtripProject(context,pageErrors,TEC9_CLASSIC_VIEWMODEL_MODEL_ID,TEC9_CLASSIC_VIEWMODEL_NAME,viewSaved.glb,viewSaved.glbInfo.meshes,"19-viewmodel-glb-roundtrip.png");

  // Contact sheet: fourteen world views and two viewmodel views.
  const sheetNames=[...worldViews.map(item=>item[0]),"17-viewmodel-muzzle","18-viewmodel-three-quarter"];
  const dataUrls=await Promise.all(sheetNames.map(async name=>"data:image/png;base64,"+(await readFile(path.join(evidence,name+".png"))).toString("base64")));
  const sheet=await browser.newPage({viewport:{width:1600,height:1200}});
  await sheet.setContent('<html><body style="margin:0;background:#111"><canvas id="sheet" width="1600" height="1200"></canvas></body></html>');
  await sheet.evaluate(async sources=>{
    const canvas=document.getElementById("sheet"),ctx=canvas.getContext("2d"),w=400,h=300;
    ctx.fillStyle="#111";ctx.fillRect(0,0,canvas.width,canvas.height);
    for(let i=0;i<sources.length;i++){
      const img=new Image();img.src=sources[i];await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});
      const x=(i%4)*w,y=Math.floor(i/4)*h,s=Math.min(w/img.width,h/img.height),iw=img.width*s,ih=img.height*s;
      ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    }
  },dataUrls);
  await sheet.locator("#sheet").screenshot({path:path.join(evidence,"contact-sheet-4x4.png")});
  await sheet.close();

  // Save both project entries in the shared Modeler library.
  const indexFile=path.join(projects,"index.json");
  const index=JSON.parse(await readFile(indexFile,"utf8"));
  const now=new Date().toISOString();
  index.projects=[
    {id:TEC9_CLASSIC_VIEWMODEL_MODEL_ID,name:TEC9_CLASSIC_VIEWMODEL_NAME,modelId:TEC9_CLASSIC_VIEWMODEL_MODEL_ID,version:1,updatedAt:now,asset:"./"+TEC9_CLASSIC_VIEWMODEL_MODEL_ID+"/model.glb"},
    {id:TEC9_CLASSIC_MODEL_ID,name:TEC9_CLASSIC_NAME,modelId:TEC9_CLASSIC_MODEL_ID,version:1,updatedAt:now,asset:"./"+TEC9_CLASSIC_MODEL_ID+"/model.glb"},
    ...index.projects.filter(project=>![TEC9_CLASSIC_MODEL_ID,TEC9_CLASSIC_VIEWMODEL_MODEL_ID].includes(project.id))
  ];
  await writeFile(indexFile,JSON.stringify(index,null,2)+"\n");

  // Verify full editable phone route and a real camera command on the saved shared project.
  const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const phone=await phoneContext.newPage();
  phone.on("pageerror",error=>pageErrors.push(error.message));
  await phone.route("https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**",async route=>{
    const relative=new URL(route.request().url()).pathname.split("/main/")[1];
    try{await route.fulfill({body:await readFile(path.join(root,decodeURIComponent(relative))),headers:{"access-control-allow-origin":"*"}});}
    catch{await route.fulfill({status:404});}
  });
  await phone.goto(base+"&editProject="+TEC9_CLASSIC_MODEL_ID,{waitUntil:"domcontentloaded",timeout:90000});
  const phoneRequestFailures=[];
  phone.on("requestfailed",request=>phoneRequestFailures.push({url:request.url(),error:request.failure()?.errorText||"request failed"}));
  await phone.waitForFunction(projectId=>window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().modelId===projectId,
    TEC9_CLASSIC_MODEL_ID,{timeout:90000});
  const phoneInspection=await phone.evaluate(()=>window.worldForgeCommandCenter.execute({op:"MODEL.INSPECT"}));
  const phoneMeshCount=phoneInspection.parts?.length??phoneInspection.meshes?.length??phoneInspection.meshCount??0;
  if(phoneMeshCount<=0)throw new Error("Shared phone editor opened the project identity but returned no inspectable meshes: "+JSON.stringify(phoneInspection));
  const before=await phone.locator("#view").screenshot();
  const phoneRotation=await phone.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:-.65,beta:1.2,radius:.9,target:{x:0,y:.055,z:0}}));
  await phone.waitForTimeout(600);
  const after=await phone.locator("#view").screenshot();
  report.phoneEditor={opened:true,modelId:TEC9_CLASSIC_MODEL_ID,meshCount:phoneMeshCount,
    rotationCommandOk:phoneRotation?.ok!==false,rotationResult:phoneRotation,screenshotChanged:before.compare(after)!==0,
    requestFailures:phoneRequestFailures};
  report.phoneEditor.rotationVerified=report.phoneEditor.rotationCommandOk&&report.phoneEditor.screenshotChanged;
  await phone.screenshot({path:path.join(evidence,"20-phone-editor-rotated.png")});
  await phone.setViewportSize({width:844,height:390});
  await phone.waitForTimeout(600);
  await phone.screenshot({path:path.join(evidence,"21-phone-editor-landscape.png")});

  report.referenceFiles=report.referenceFiles.map(({filePath,...item})=>item);
  report.pageErrors=pageErrors;
  report.consoleErrors=consoleErrors;
  report.world.visualReview="pending-owner";
  report.viewmodel.visualReview="pending-owner";
  if(pageErrors.length)report.failures.push({pageErrors});
  if(!report.world.geometryAuditPassed||!report.viewmodel.geometryAuditPassed)report.failures.push("Geometry audit did not pass for both variants.");
  if(!report.world.roundtrip?.geometryAuditPassed||!report.viewmodel.roundtrip?.geometryAuditPassed)report.failures.push("GLB round-trip did not pass for both variants.");
  if(!report.phoneEditor.rotationVerified)report.failures.push("Full-editor phone route/rotation was not verified.");
}catch(error){
  report.failures.push(error.stack||String(error));
}finally{
  await writeFile(path.join(evidence,"report.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));
  await browser.close();
  server.close();
}
if(report.failures.length)process.exit(1);
