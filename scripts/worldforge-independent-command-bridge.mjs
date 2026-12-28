import { createServer } from "node:http";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = process.cwd();
const output = path.resolve("artifacts/worldforge-independent-bridge");
const referenceTemp = path.resolve("/tmp/tec9-reference-images");
const port = 4174;
const projectName = (process.env.WORLDFORGE_PROJECT_NAME || "TEC-9 · Classic full-size — silhouette review").slice(0, 120);
const projectId = (process.env.WORLDFORGE_PROJECT_ID || "").trim();
const modulePath = (process.env.WORLDFORGE_COMMAND_MODULE || "").trim();
if (!/^[a-z0-9][a-z0-9._-]{1,79}$/i.test(projectId)) throw new Error("Set WORLDFORGE_PROJECT_ID to a unique safe project ID.");
if (["tec9-r4-authored-independent-v2","tec9-r4-03","tec9-new-authored-master-r4"].includes(projectId)) throw new Error("This workflow creates new projects; it cannot overwrite accepted legacy TEC-9 identities.");

let commandList = [];
let commandDescriptor;
if (modulePath) {
  const absolute = path.resolve(root, modulePath);
  if (!absolute.startsWith(root + path.sep)) throw new Error("Command module must stay inside the repository.");
  const loaded = await import(pathToFileURL(absolute).href);
  commandList = typeof loaded.getWorldForgeTypedCommands === "function" ? loaded.getWorldForgeTypedCommands() : loaded.commands;
  if (!Array.isArray(commandList) || !commandList.length) throw new Error("Command module must export a non-empty typed commands array.");
  commandDescriptor = {
    op: "AUTHORED_COMMAND_MODULE",
    module: modulePath,
    commandCount: commandList.length,
    envelopeMm: loaded.TEC9_ENVELOPE_MM || null,
    components: loaded.TEC9_SILHOUETTE_COMPONENTS || null
  };
} else {
  const commandJson = (process.env.WORLDFORGE_COMMAND_JSON || "").trim() || (await readFile("docs/navaja-game-prop-command.json","utf8")).trim();
  if (!commandJson || commandJson.length > 131072) throw new Error("Provide WORLDFORGE_COMMAND_JSON (1–131072 characters).");
  const command = JSON.parse(commandJson);
  if (!command || typeof command !== "object" || Array.isArray(command) || typeof command.op !== "string") throw new Error("Expected a typed command object with string op.");
  commandDescriptor = command;
  commandList = command.op === "BATCH.RUN" ? command.commands : [command];
}
if (!Array.isArray(commandList) || !commandList.length || commandList.length > 256) throw new Error("Expected 1–256 typed authoring commands.");

const referenceSources = [
  {viewId:"tec9-original-left", url:"https://cdn.rockislandauction.com/dev_cdn/2025/417.jpg", file:"TEC9_RockIsland_Lot417_left_profile.jpg", input:"#mfgLocalLeftReference", sourceTitle:"Intratec Tec-9 Semi-Automatic Pistol · Rock Island Auction Lot 417 · left profile"},
  {viewId:"tec9-original-right", url:"https://cdn.rockislandauction.com/dev_cdn/2025/thumbs/417-1.jpg?cachebust=2019-09-19T17%3A05%3A53.000Z", file:"TEC9_RockIsland_Lot417_right_profile.jpg", input:"#mfgLocalRightReference", sourceTitle:"Intratec Tec-9 Semi-Automatic Pistol · Rock Island Auction Lot 417 · opposite-side profile"}
];
const observations = {
  "tec9-original-left": [
    "horizontal rounded upper receiver with a continuous top line",
    "compact forward cylindrical shroud with a clearly perforated outer silhouette",
    "straight magazine ahead of the rearward angled grip"
  ],
  "tec9-original-right": [
    "rounded rear receiver cap and long shallow upper receiver profile",
    "broad angled polymer grip with a clearly visible textured panel",
    "straight detachable magazine hanging forward of the grip"
  ]
};
const referenceAlignment = { lengthMm:318, axisMap:{length:"x",height:"y",width:"z"} };

const mime = new Map([[".html","text/html; charset=utf-8"],[".js","text/javascript; charset=utf-8"],[".mjs","text/javascript; charset=utf-8"],[".css","text/css; charset=utf-8"],[".json","application/json; charset=utf-8"],[".glb","model/gltf-binary"],[".png","image/png"],[".jpg","image/jpeg"],[".svg","image/svg+xml"],[".woff2","font/woff2"]]);
const server = createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
    const requested = pathname === "/" ? "/engine/v2/worldforge-reference.html" : pathname;
    const file = path.resolve(root, "." + requested);
    if (!file.startsWith(root + path.sep)) throw new Error("Path traversal blocked.");
    const body = await readFile(file);
    res.writeHead(200,{"Content-Type":mime.get(path.extname(file)) || "application/octet-stream","Cache-Control":"no-store"});
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(resolve => server.listen(port,"127.0.0.1",resolve));
let browser;
try {
  await mkdir(output,{recursive:true});
  await mkdir(referenceTemp,{recursive:true});
  browser = await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
  const context = await browser.newContext({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror",error=>pageErrors.push(error.message));
  const url = `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&debugSilhouette=1`;
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute && !!window.__WORLDFORGE_WORKSPACE__?.execute,null,{timeout:150000});
  const initial = await page.evaluate(()=>{
    const ws=window.__WORLDFORGE_WORKSPACE__;
    if(ws.activeModel?.id) throw new Error("Refusing to run on an already-open model: "+ws.activeModel.id);
    return {activeModel:ws.activeModel,commandCenter:{schema:window.worldForgeCommandCenter.schema,version:window.worldForgeCommandCenter.version}};
  });
  if(initial.activeModel!==null) throw new Error("Independent bridge must start without an existing model.");

  const audit = await page.evaluate(items=>{
    const center=window.worldForgeCommandCenter, capabilities=center.help().capabilities||{};
    for(const item of items){
      if(!item||typeof item!=="object"||Array.isArray(item)||typeof item.op!=="string") throw new Error("Every item must be a typed command.");
      const capability=capabilities[item.op];
      if(!capability||capability.status!=="implemented") throw new Error("Command is not implemented by the modeler: "+item.op);
      if(capability.mutates!==true) throw new Error("Authoring command must mutate the project: "+item.op);
      if(["PROJECT.CREATE","PROJECT.OPEN_SHARED","PROJECT.CHECKPOINT.RESTORE"].includes(item.op)) throw new Error("Project identity commands are controlled by the runner.");
      if(!item.material||typeof item.material!=="object"||Array.isArray(item.material)) throw new Error("Every silhouette mesh must carry a full PBR material object.");
    }
    return {mutates:true,operationCount:items.length,schema:center.schema,version:center.version};
  },commandList);

  const runCommand = async command => {
    const result=await page.evaluate(value=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command:value,args:{command:value}}),command);
    if(!result||result.ok===false) throw new Error("Modeler rejected "+command.op+": "+JSON.stringify(result));
    return result;
  };
  const projectCommand={op:"PROJECT.CREATE",modelId:projectId,name:projectName};
  const projectInit=await runCommand(projectCommand);
  const autopilotInitial=await runCommand({op:"AUTOPILOT.INSPECT"});
  if(autopilotInitial.currentStage!=="method") throw new Error("New TEC-9 project must begin at MFG method selection, got "+autopilotInitial.currentStage);
  const methodStage=await runCommand({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
  if(methodStage.currentStage!=="references") throw new Error("MFG method stage did not advance to references.");

  const referenceImports=[];
  for(const reference of referenceSources) referenceImports.push(await runCommand({op:"MFG.REFERENCE.IMPORT",viewId:reference.viewId}));
  const referenceImageEvidence=[];
  for(const reference of referenceSources){
    const refPage=await context.newPage();
    try{
      const response=await refPage.goto(reference.url,{
        waitUntil:"load",timeout:60000,
        referer:"https://www.rockislandauction.com/detail/2025/417/intratec-tec9-semiautomatic-pistol-with-accessories"
      });
      const responseInfo={
        status:response?.status()??null,
        finalUrl:response?.url()||reference.url,
        contentType:response?.headers?.()["content-type"]||""
      };
      if(responseInfo.status!==null&&responseInfo.status>=400){
        throw new Error("TEC-9 reference server returned HTTP "+responseInfo.status+" for "+reference.viewId+" ("+responseInfo.finalUrl+").");
      }
      try{
        await refPage.waitForFunction(()=>document.images.length>0&&document.images[0].complete&&document.images[0].naturalWidth>0,null,{timeout:15000});
      }catch(error){
        const imageState=await refPage.evaluate(()=>({
          title:document.title,contentType:document.contentType,
          bodyText:(document.body?.innerText||"").slice(0,240),
          images:Array.from(document.images).slice(0,4).map(img=>({src:img.currentSrc||img.src,complete:img.complete,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight}))
        }));
        throw new Error("TEC-9 reference image did not decode for "+reference.viewId+"; response="+JSON.stringify(responseInfo)+"; page="+JSON.stringify(imageState)+"; "+error.message);
      }
      const prepared=await refPage.evaluate(()=>{
        const img=document.images[0],naturalWidth=img.naturalWidth,naturalHeight=img.naturalHeight;
        const maxEdge=1600,scale=Math.min(1,maxEdge/Math.max(naturalWidth,naturalHeight));
        const width=Math.max(1,Math.round(naturalWidth*scale)),height=Math.max(1,Math.round(naturalHeight*scale));
        const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
        const context=canvas.getContext("2d");context.drawImage(img,0,0,width,height);
        return {naturalWidth,naturalHeight,width,height,dataUrl:canvas.toDataURL("image/jpeg",0.9)};
      });
      const file=path.join(referenceTemp,reference.file);
      const bytes=Buffer.from(prepared.dataUrl.split(",")[1],"base64");
      if(bytes.length>14*1024*1024)throw new Error("Compressed reference exceeds safe upload size: "+reference.viewId+" ("+bytes.length+" bytes).");
      await writeFile(file,bytes);
      await page.locator(reference.input).setInputFiles(file);
      try{
        await page.waitForFunction(viewId=>{
          const refs=window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls||[];
          return refs.some(item=>item.id===viewId&&item.localReferenceId);
        },reference.viewId,{timeout:30000});
      }catch(error){
        const status=await page.locator("#mfgSilhouetteStatus").textContent().catch(()=>"");
        const refs=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls?.map(item=>({id:item.id,hasLocal:!!item.localReferenceId,localName:item.localReferenceName}))||[]);
        throw new Error("Local reference upload failed for "+reference.viewId+"; status="+status+"; refs="+JSON.stringify(refs)+"; "+error.message);
      }
      referenceImageEvidence.push({
        viewId:reference.viewId,url:reference.url,
        responseStatus:responseInfo.status,responseContentType:responseInfo.contentType,finalUrl:responseInfo.finalUrl,
        naturalWidth:prepared.naturalWidth,naturalHeight:prepared.naturalHeight,
        uploadedWidth:prepared.width,uploadedHeight:prepared.height,uploadedBytes:bytes.length,
        mimeType:"image/jpeg",uploadedLocally:true
      });
    } finally { await refPage.close(); }
  }
  await page.waitForFunction(()=>{
    const refs=window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls||[];
    return refs.filter(item=>item.localReferenceId).length===2;
  },null,{timeout:45000});
  const referenceConfirmation=await runCommand({op:"MFG.REFERENCE.CONFIRM"});
  const referenceAnalysis=await runCommand({op:"REFERENCE.ANALYZE",observations});
  const alignment=await runCommand({op:"REFERENCE.ALIGN",...referenceAlignment});
  // Reference analysis/alignment complete the reference stage and expose Blockout.
  // Do not run AUTOPILOT.RUN_CURRENT_STAGE here: that validates/saves Blockout
  // and requires the owner's exact-geometry REFERENCE.VERIFY approval.
  const autopilotAtBlockout=await runCommand({op:"AUTOPILOT.INSPECT"});
  if(autopilotAtBlockout.currentStage!=="blockout") throw new Error("Reference-first MFG workflow did not enter Blockout.");

  for(let i=0;i<commandList.length;i++){
    await runCommand(commandList[i]);
  }
  const activeAfterCommand=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel);
  if(!activeAfterCommand?.id) throw new Error("Typed commands did not leave an active independent project model.");
  const inspection=await runCommand({op:"MODEL.INSPECT"});
  const geometryAudit=await runCommand({op:"AUDIT.GEOMETRY",target:"all"});
  if(geometryAudit.passed!==true) throw new Error("AUDIT.GEOMETRY failed: "+JSON.stringify(geometryAudit));

  const silhouetteCheck=await runCommand({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});
  await page.waitForTimeout(500);
  const silhouetteUi=await page.evaluate(()=>({
    status:document.getElementById("mfgSilhouetteStatus")?.textContent||""
  }));
  // Capture diagnostic and exact profile frames directly from their canvases.
  // The diagnostic canvas is intentionally display:none in the normal UI.
  const silhouetteDebug=await page.evaluate(()=>{
    const canvas=document.getElementById("mfgSilhouetteDiagnostic");
    const toPng=element=>{try{return element?.toDataURL?.("image/png")||null;}catch(error){return null;}};
    return {
      diagnosticDataUrl:toPng(canvas),
      leftProfileDataUrl:window.__TEC9_LAST_SILHOUETTE_DATA_URLS__?.["tec9-original-left"]||null,
      rightProfileDataUrl:window.__TEC9_LAST_SILHOUETTE_DATA_URLS__?.["tec9-original-right"]||null,
      captureDebug:window.__TEC9_CAPTURE_DEBUG__||{}
    };
  });
  const writeDataUrl=async(name,dataUrl)=>{
    if(typeof dataUrl==="string"&&dataUrl.startsWith("data:image/png;base64,"))
      await writeFile(path.join(output,name),Buffer.from(dataUrl.split(",")[1],"base64"));
  };
  await writeDataUrl("silhouette-diagnostic.png",silhouetteDebug.diagnosticDataUrl);
  await writeDataUrl("model-profile-left.png",silhouetteDebug.leftProfileDataUrl);
  await writeDataUrl("model-profile-right.png",silhouetteDebug.rightProfileDataUrl);
  const {diagnosticDataUrl,leftProfileDataUrl,rightProfileDataUrl,...silhouetteDebugMetadata}=silhouetteDebug;
  await writeFile(path.join(output,"silhouette-check.json"),JSON.stringify({
    silhouetteCheck,silhouetteUi,geometryAudit,referenceImageEvidence,
    silhouetteDebug:silhouetteDebugMetadata
  },null,2));

  const cameraViews=[
    {name:"front",alpha:0,beta:Math.PI/2},{name:"rear",alpha:Math.PI,beta:Math.PI/2},
    {name:"left",alpha:-Math.PI/2,beta:Math.PI/2},{name:"right",alpha:Math.PI/2,beta:Math.PI/2},
    {name:"top",alpha:0,beta:0.12},{name:"bottom",alpha:0,beta:Math.PI-0.12},
    {name:"front-left",alpha:-Math.PI/4,beta:1.05},{name:"front-right",alpha:Math.PI/4,beta:1.05},
    {name:"rear-left",alpha:-3*Math.PI/4,beta:1.05},{name:"rear-right",alpha:3*Math.PI/4,beta:1.05},
    {name:"receiver-close",alpha:-Math.PI/3,beta:1.22,zoom:true},
    {name:"grip-close",alpha:-Math.PI/2,beta:1.28,zoom:true},
    {name:"magazine-close",alpha:Math.PI/3,beta:1.28,zoom:true},
    {name:"front-end-close",alpha:0.2,beta:1.24,zoom:true}
  ];
  const renderEvidence={};
  for(const view of cameraViews){
    for(let pass=0;pass<2;pass++){
      await page.evaluate(async camera=>window.__WORLDFORGE_WORKSPACE__.execute({op:"set_camera",args:{fit:true,alpha:camera.alpha,beta:camera.beta,radius:camera.zoom?0.48:undefined}}),view);
      await page.waitForTimeout(250);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
    const rendered=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command:{op:"INSPECT.RENDER"},args:{command:{op:"INSPECT.RENDER"}}}));
    if(!rendered||rendered.ok===false||typeof rendered.imageDataUrl!=="string"||!rendered.imageDataUrl.startsWith("data:image/png;base64,")) throw new Error("INSPECT.RENDER failed for "+view.name+": "+JSON.stringify(rendered));
    const png=Buffer.from(rendered.imageDataUrl.split(",")[1],"base64");
    if(png.length<100||png.subarray(0,8).toString("hex")!=="89504e470d0a1a0a") throw new Error("Invalid "+view.name+" render PNG.");
    await writeFile(path.join(output,view.name+".png"),png);
    renderEvidence[view.name]={bytes:png.length,width:rendered.width,height:rendered.height,modelId:rendered.modelId};
  }
  await writeFile(path.join(output,"render.png"),await readFile(path.join(output,"front.png")));
  await page.screenshot({path:path.join(output,"viewport.png"),fullPage:true});

  const saved=await runCommand({op:"PROJECT.SAVE"});
  if(!saved?.ok||saved.modelId!==projectId||!saved.glb?.base64) throw new Error("Typed PROJECT.SAVE failed or returned a different project identity: "+JSON.stringify({ok:saved?.ok,modelId:saved?.modelId,expected:projectId,hasGlb:!!saved?.glb?.base64}));
  const exported={glb:saved.glb,inspection:await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.execute({op:"inspect",args:{}}))};
  if(!exported.glb?.base64||exported.glb.byteLength<1000) throw new Error("Independent project GLB export failed.");
  const savedSummary={ok:true,modelId:saved.modelId,checkpointModelId:saved.checkpoint?.modelId||null,metadataProjectId:saved.metadata?.modelId||null};
  const glb=Buffer.from(exported.glb.base64,"base64");
  if(glb.subarray(0,4).toString()!=="glTF") throw new Error("Exported file is not a valid GLB.");
  await writeFile(path.join(output,"model.glb"),glb);
  const autopilotFinal=await runCommand({op:"AUTOPILOT.INSPECT"});
  const report={
    schema:"solo.worldforge.independent-command-bridge/v1",
    status:pageErrors.length?"failed":silhouetteCheck.passed===true?"passed":"silhouette-failed",
    projectName,projectId,localProject:savedSummary,initial,command:commandDescriptor,audit,projectInit,
    methodStage,referenceImports,referenceImageEvidence,referenceConfirmation,referenceAnalysis,alignment,autopilotAtBlockout,
    commandCount:commandList.length,inspection,geometryAudit,silhouetteCheck,silhouetteUi,renderEvidence,
    model:exported.inspection,meshCount:inspection?.meshes?.length??null,glbBytes:glb.length,renderBytes:renderEvidence.front?.bytes??null,
    autopilotFinal,pageErrors,protectedR4Touched:false,geometryChangedOnlyThroughTypedCommands:true,
    referenceFirstWorkflow:true,manualReferenceVerification:"pending-owner-review",blockoutSnapshotSaved:false,
    visualAcceptance:"pending-owner-review"
  };
  await writeFile(path.join(output,"result.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));
  if(pageErrors.length) throw new Error("Browser page errors: "+pageErrors.join("; "));
  if(silhouetteCheck.passed!==true) throw new Error("TEC-9 silhouette did not meet the two-profile 72% reference gate. The diagnostic and 14 views are uploaded; no project will be published.");
} catch(error) {
  await writeFile(path.join(output,"failure.txt"),error?.stack||String(error)).catch(()=>{});
  throw error;
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
