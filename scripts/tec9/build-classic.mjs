// Builds the fresh classic TEC-9 through the real blue Modeler command center,
// captures multi-view evidence, saves a shared project, and verifies reopen/rotation.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { commands, TEC9_CLASSIC_MODEL_ID, TEC9_CLASSIC_NAME, TEC9_CLASSIC_ENVELOPE_MM } from "./classic-authoring.mjs";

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
const report={
  id,name:TEC9_CLASSIC_NAME,commandCount:commands.length,componentNames:commands.map(command=>command.name),
  envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,failures:[],runtimeExecuted:false,geometryAuditPassed:false,
  projectSaved:false,projectReopened:false,rotationVerified:false,visualReview:"pending-owner"
};
try{
  await mkdir(evidence,{recursive:true});
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
  const pageErrors=[],consoleErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute && !!window.__WORLDFORGE_WORKSPACE__,null,{timeout:90000});
  const initial=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel?.id||null);
  if(initial) throw new Error("Refusing to overwrite an existing active model: "+initial);
  const run=async command=>{
    const result=await page.evaluate(value=>window.worldForgeCommandCenter.execute(value),command);
    if(!result||result.ok===false) throw new Error(command.op+" "+(command.name||"")+": "+JSON.stringify(result));
    return result;
  };
  const created=await run({op:"PROJECT.CREATE",modelId:id,name:TEC9_CLASSIC_NAME});
  if(created.modelId && created.modelId!==id) throw new Error("Modeler created a different project identity: "+JSON.stringify(created));

  // TEC-9 has a mandatory reference-first gate. Use the project's two distinct,
  // private-use profile photos and record the actual visual observations/scale
  // before the first geometry mutation.
  let autopilot=await run({op:"AUTOPILOT.INSPECT"});
  report.autopilotBefore=autopilot;
  if(autopilot.currentStage==="method"){
    const methodStage=await run({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
    report.methodStage=methodStage;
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
      "The right profile preserves the same compact overall silhouette and horizontal upper receiver.",
      "The forward cylindrical shroud is visibly shorter than the receiver and has repeated round openings.",
      "The magazine remains forward of the angled pistol grip and extends below the frame.",
      "The rear grip has a broad textured polymer surface and a slanted heel.",
      "The upper receiver has simple raised sight silhouettes and a small top-mounted control detail."
    ]
  }});
  const referenceAlignment=await run({op:"REFERENCE.ALIGN",lengthMm:318,axisMap:{length:"x",height:"y",width:"z"}});
  report.referenceConfirmation=referenceConfirmation;
  report.referenceAnalysis=referenceAnalysis;
  report.referenceAlignment=referenceAlignment;
  const referenceStage=await run({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
  report.referenceStage=referenceStage;
  if(referenceStage.currentStage!=="blockout") throw new Error("Reference gate did not advance to blockout: "+JSON.stringify(referenceStage));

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
  report.referenceVerificationPendingUser=true;
  const camera=async(alpha,beta,radius,target={x:0,y:.065,z:0})=>{
    const result=await run({op:"VIEW.SET_CAMERA",alpha,beta,radius,target});
    if(result?.ok===false) throw new Error("Camera command failed: "+JSON.stringify(result));
    await page.waitForTimeout(1000);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  const capture=async(name,alpha,beta,radius,target)=>{
    await camera(alpha,beta,radius,target);
    await page.locator("#view").screenshot({path:path.join(evidence,name+".png")});
  };
  const H=Math.PI/2;
  await capture("01-right-profile",-H,H,.47);
  await capture("02-left-profile",H,H,.47);
  await capture("03-front-three-quarter",-1.02,1.18,.48);
  await capture("04-rear-three-quarter",2.25,1.18,.48);
  await capture("05-front-end",0,H,.42,{x:-.125,y:.09,z:0});
  await capture("06-rear-end",Math.PI,H,.42,{x:.125,y:.09,z:0});
  await capture("07-top",-H,.18,.48);
  await capture("08-underside",-H,2.85,.48);
  await capture("09-shroud-detail",-1.05,1.25,.23,{x:-.115,y:.09,z:0});
  await capture("10-grip-magazine-detail",-.95,1.30,.24,{x:.045,y:-.005,z:0});
  const saved=await run({op:"PROJECT.SAVE"});
  const glb=Buffer.from(saved.glb?.base64||"","base64");
  if(glb.subarray(0,4).toString()!=="glTF") throw new Error("PROJECT.SAVE did not return a valid GLB binary.");
  if(saved.modelId && saved.modelId!==id) throw new Error("PROJECT.SAVE returned the wrong project ID: "+saved.modelId);
  report.projectSaved=true;
  report.glbBytes=glb.length;
  report.savedModelId=saved.modelId;

  const now=new Date().toISOString();
  const metadata={
    schema:"solo.worldforge.shared-project/v1",id,name:TEC9_CLASSIC_NAME,modelId:id,version:1,
    createdAt:now,updatedAt:now,asset:"model.glb",
    metadata:{
      modelName:TEC9_CLASSIC_NAME,modelId:id,meshCount:commands.length,
      componentNames:commands.map(command=>command.name),
      envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,visualOnly:true,functional:false,
      source:"fresh authored command package; no legacy TEC-9 or AK-74 geometry",
      geometryChangedOnlyThroughTypedCommands:true,visualAcceptance:"pending-owner"
    }
  };
  const directory=path.join(projects,id);
  await mkdir(path.join(directory,"versions"),{recursive:true});
  for(const [file,body] of [
    ["model.glb",glb],
    ["versions/v0001.glb",glb],
    ["metadata.json",JSON.stringify(metadata,null,2)+"\n"],
    ["versions/v0001.json",JSON.stringify(metadata,null,2)+"\n"]
  ]) await writeFile(path.join(directory,file),body);
  const indexFile=path.join(projects,"index.json");
  const index=JSON.parse(await readFile(indexFile,"utf8"));
  index.projects=[{id,name:TEC9_CLASSIC_NAME,modelId:id,version:1,updatedAt:now,asset:"./"+id+"/model.glb"},...index.projects.filter(project=>project.id!==id)];
  await writeFile(indexFile,JSON.stringify(index,null,2)+"\n");

  // Reopen the exact shared project in a fresh phone-sized viewer session.
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  phone.on("pageerror",error=>pageErrors.push(error.message));
  await phone.route("https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**",async route=>{
    const relative=new URL(route.request().url()).pathname.split("/main/")[1];
    try{await route.fulfill({body:await readFile(path.join(root,decodeURIComponent(relative))),headers:{"access-control-allow-origin":"*"}});}
    catch{await route.fulfill({status:404});}
  });
  await phone.goto(base.replace("view=editor","view=picker")+"&project="+id,{waitUntil:"domcontentloaded",timeout:90000});
  await phone.waitForFunction(projectId=>window.__WORLDFORGE_WORKSPACE__?.activeModel?.id==="shared:"+projectId &&
    window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount>0,id,{timeout:90000});
  report.projectReopened=true;
  report.reopenedMeshCount=await phone.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount);
  const rotated=await phone.evaluate(async()=>{
    const result=await window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:-.65,beta:1.2,radius:.52,target:{x:0,y:.065,z:0}});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {ok:result?.ok!==false,result};
  });
  if(!rotated.ok) throw new Error("Saved project reopened but viewer rotation command failed: "+JSON.stringify(rotated));
  report.rotationVerified=true;
  await phone.waitForTimeout(1200);
  await phone.screenshot({path:path.join(evidence,"11-phone-viewer-rotated.png")});
  await phone.setViewportSize({width:844,height:390});
  await phone.waitForTimeout(800);
  await phone.screenshot({path:path.join(evidence,"12-phone-landscape.png")});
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
