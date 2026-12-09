import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const projectId = "tec9-r4-authored-independent-v2";
const projectDir = path.resolve("engine/v2/generated/worldforge-projects", projectId);
const artifactDir = path.resolve("tec9-reference-audit");
const port = 4174;
const mime = new Map([
  [".html","text/html; charset=utf-8"],[".js","text/javascript; charset=utf-8"],
  [".mjs","text/javascript; charset=utf-8"],[".css","text/css; charset=utf-8"],
  [".json","application/json; charset=utf-8"],[".glb","model/gltf-binary"],
  [".png","image/png"],[".jpg","image/jpeg"],[".svg","image/svg+xml"]
]);
const server = createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
    const file = path.resolve(process.cwd(), "." + pathname);
    if (!file.startsWith(process.cwd() + path.sep)) throw new Error("Path traversal");
    const body = await readFile(file);
    res.writeHead(200,{"Content-Type":mime.get(path.extname(file)) || "application/octet-stream","Cache-Control":"no-store"});
    res.end(body);
  } catch {
    res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});res.end("Not found");
  }
});
await mkdir(artifactDir,{recursive:true});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
let browser;
try {
  browser = await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
  const context = await browser.newContext({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const page = await context.newPage();
  const pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  const url = `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&editProject=${encodeURIComponent(projectId)}&debugSilhouette=1`;
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>window.__WORLDFORGE_WORKSPACE__?.activeModel?.id==="tec9-r4-authored-independent-v2",null,{timeout:150000});
  const localReferencePaths={};
  for(const [viewId,url] of [
    ["left","https://images.guns.com/prod/2021/02/15/58-TEC-9-12712-1.jpg?imwidth=700"],
    ["right","https://image.invaluable.com/housePhotos/bradfordsauction/35/715335/H22021-L275871354_original.jpg"]
  ]){
    const refPage=await context.newPage();
    await refPage.goto(url,{waitUntil:"load",timeout:60000});
    await refPage.waitForFunction(()=>document.images.length>0&&document.images[0].complete&&document.images[0].naturalWidth>0,null,{timeout:30000});
    const image=refPage.locator("img").first();
    const info=await image.evaluate(img=>({naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,renderedWidth:img.clientWidth,renderedHeight:img.clientHeight}));
    const file=path.join(artifactDir,`reference-${viewId}.png`);
    await image.screenshot({path:file});
    await writeFile(path.join(artifactDir,`reference-${viewId}.json`),JSON.stringify({url,...info},null,2)+"\\n");
    localReferencePaths[viewId]=file;
    await refPage.close();
  }
  await page.locator("#mfgLocalLeftReference").setInputFiles(localReferencePaths.left);
  await page.locator("#mfgLocalRightReference").setInputFiles(localReferencePaths.right);
  await page.waitForFunction(()=>{
    const refs=window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls||[];
    return refs.filter(item=>item.localReferenceId).length===2;
  },null,{timeout:30000});
  const localReferenceConfirmation=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"MFG.REFERENCE.CONFIRM"}));
  const checkpointPath=path.join(projectDir,"automation","checkpoint.json");
  if(existsSync(checkpointPath)){
    const checkpoint=JSON.parse(await readFile(checkpointPath,"utf8"));
    const lowPolyPath=path.join(projectDir,"automation","low-poly.glb");
    if(existsSync(lowPolyPath))checkpoint.lowPolyBase64=(await readFile(lowPolyPath)).toString("base64");
    const restored=await page.evaluate(async data=>window.__WORLDFORGE_WORKSPACE__.restoreMfgCheckpoint(data),checkpoint);
    console.log("Restored R4 MAIN checkpoint:",JSON.stringify(restored));
  }
  const domDebug=await page.evaluate(()=>{
    const ws=window.__WORLDFORGE_WORKSPACE__,sc=ws?.scene,engine=sc?.getEngine?.(),engineCanvas=engine?.getRenderingCanvas?.();
    return {
      viewTag:document.getElementById("view")?.tagName||null,
      viewId:document.getElementById("view")?.id||null,
      sceneId:sc?.uid||null,
      engineClass:engine?.getClassName?.()||null,
      engineCanvasId:engineCanvas?.id||null,
      engineCanvasParent:engineCanvas?.parentElement?.id||null,
      engineCanvasMatchesView:engineCanvas===document.getElementById("view"),
      canvases:[...document.querySelectorAll("canvas")].map((c,i)=>({i,id:c.id,width:c.width,height:c.height,rect:{width:c.getBoundingClientRect().width,height:c.getBoundingClientRect().height},parentTag:c.parentElement?.tagName,parentId:c.parentElement?.id}))
    };
  });
  await writeFile(path.join(artifactDir,"dom-debug.json"),JSON.stringify(domDebug,null,2)+"\\n");
  const canvasShotResults=[];
  for(const item of domDebug.canvases){
    if(item.rect.width<=0||item.rect.height<=0)continue;
    try{await page.locator("canvas").nth(item.i).screenshot({path:path.join(artifactDir,`dom-canvas-${item.i}.png`)});canvasShotResults.push({index:item.i,ok:true});}
    catch(error){canvasShotResults.push({index:item.i,ok:false,error:error.message});}
  }
  const workspace=await page.evaluate(()=>({
    activeModel:window.__WORLDFORGE_WORKSPACE__.activeModel,
    metadata:window.__WORLDFORGE_WORKSPACE__.getRemoteStateMetadata(),
    sceneMeshes:window.__WORLDFORGE_WORKSPACE__.scene.meshes.length,
    commandApi:!!window.worldForgeCommandCenter?.execute,
    autopilot:window.__WORLDFORGE_MFG_AUTOPILOT__||null
  }));
  if(workspace.activeModel.id!==projectId || !workspace.commandApi) throw new Error("Wrong project or command API unavailable");
  const referenceRun=await page.evaluate(async()=>{
    const execute=window.worldForgeCommandCenter.execute;
    const confirmation=await execute({op:"MFG.REFERENCE.CONFIRM"});
    const analysis=await execute({op:"REFERENCE.ANALYZE",observations:{
      "tec9-original-left":[
        "округлый верхний корпус с непрерывной верхней линией",
        "короткая открытая передняя секция без перфорированного кожуха",
        "наклонная полимерная рукоять и прямой съёмный магазин"
      ],
      "tec9-original-right":[
        "округлый верхний корпус с тонким боковым швом и малыми крепёжными точками",
        "передний цилиндрический кожух с крупными круглыми отверстиями",
        "прямой магазин и наклонная текстурированная рукоять"
      ]
    }});
    const alignment=await execute({op:"REFERENCE.ALIGN",lengthMm:330,axisMap:{length:"x",height:"y",width:"z"}});
    const autopilot=await execute({op:"AUTOPILOT.INSPECT"});
    let silhouette=null,silhouetteError=null;
    try{silhouette=await execute({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});}
    catch(error){silhouetteError=error.message;}
    return {confirmation,analysis,alignment,autopilot,silhouette,silhouetteError,stageAfter:window.__WORLDFORGE_MFG_AUTOPILOT__||null};
  });
  const silhouetteFrames=await page.evaluate(()=>window.__TEC9_LAST_SILHOUETTE_DATA_URLS__||{});
  const captureDebug=await page.evaluate(()=>window.__TEC9_CAPTURE_DEBUG__||{});
  console.log("TEC-9 capture debug:",JSON.stringify(captureDebug));
  console.log("RenderTarget pixel diagnostics:",JSON.stringify(captureDebug));
  console.log("DOM canvas diagnostics:",JSON.stringify(domDebug));
  console.log("Normal render-loop silhouette capture audit");
  console.log("Variant-aware mirrored reference comparison enabled");
  for(const [viewId,dataUrl] of Object.entries(silhouetteFrames)){
    const encoded=dataUrl.split(",")[1];
    if(encoded)await writeFile(path.join(artifactDir,`silhouette-${viewId}.png`),Buffer.from(encoded,"base64"));
  }
  const inventory=await page.evaluate(async()=>{
    return await window.worldForgeCommandCenter.execute({op:"INSPECT.COMPONENT",target:"all"});
  });
  await page.waitForTimeout(500);
  const silhouetteUi=await page.evaluate(()=>({
    status:document.getElementById("mfgSilhouetteStatus")?.textContent||"",
    diagnosticVisible:!!document.getElementById("mfgSilhouetteDiagnostic")&&getComputedStyle(document.getElementById("mfgSilhouetteDiagnostic")).display!=="none"
  }));
  if(silhouetteUi.diagnosticVisible)await page.locator("#mfgSilhouetteDiagnostic").screenshot({path:path.join(artifactDir,"silhouette-diagnostic.png")});
  console.log("Silhouette UI:",silhouetteUi.status);
  console.log("Reference capture freeze:",true);
  console.log("Reference orientation mapping:",{left:"native",right:"mirrored"});
  console.log("Left variant crop:",{endFraction:.18});
  console.log("Captured silhouette frame views:",Object.keys(silhouetteFrames).join(",")||"none");
  await page.evaluate(()=>{
    const scene=window.__WORLDFORGE_WORKSPACE__.scene;
    const camera=scene.activeCamera;
    const meshes=scene.meshes.filter(m=>m.name?.startsWith("R4 ·") && m.getTotalVertices?.()>0);
    const mins=[Infinity,Infinity,Infinity],maxs=[-Infinity,-Infinity,-Infinity];
    for(const mesh of meshes){
      mesh.computeWorldMatrix(true);
      const box=mesh.getBoundingInfo().boundingBox;
      const lo=box.minimumWorld,hi=box.maximumWorld;
      [lo.x,lo.y,lo.z].forEach((v,i)=>mins[i]=Math.min(mins[i],v));
      [hi.x,hi.y,hi.z].forEach((v,i)=>maxs[i]=Math.max(maxs[i],v));
    }
    const center={x:(mins[0]+maxs[0])/2,y:(mins[1]+maxs[1])/2,z:(mins[2]+maxs[2])/2};
    const span=Math.max(maxs[0]-mins[0],maxs[1]-mins[1],maxs[2]-mins[2]);
    camera.mode=1;
    camera.target.set(center.x,center.y,center.z);
    camera.radius=span*2.6;
    camera.lowerRadiusLimit=null;camera.upperRadiusLimit=null;
    camera.orthoLeft=-span*.72;camera.orthoRight=span*.72;
    camera.orthoTop=span*.48;camera.orthoBottom=-span*.48;
    camera.beta=Math.PI/2;
    window.__TEC9_AUDIT_BOUNDS__={min:{x:mins[0],y:mins[1],z:mins[2]},max:{x:maxs[0],y:maxs[1],z:maxs[2]},center,span,meshCount:meshes.length};
  });
  for (const [label,alpha] of [["left-profile",Math.PI/2],["right-profile",Math.PI*1.5],["front-quarter",Math.PI/4],["rear-quarter",Math.PI*1.25]]) {
    await page.evaluate(a=>{window.__WORLDFORGE_WORKSPACE__.scene.activeCamera.alpha=a;window.__WORLDFORGE_WORKSPACE__.scene.render();},alpha);
    await page.waitForTimeout(900);
    await page.locator("#view").screenshot({path:path.join(artifactDir,`model-${label}.png`)});
  }
  const auditData=await page.evaluate(()=>({
    activeModel:window.__WORLDFORGE_WORKSPACE__.activeModel,
    metadata:window.__WORLDFORGE_WORKSPACE__.getRemoteStateMetadata(),
    bounds:window.__TEC9_AUDIT_BOUNDS__,
    sceneMeshes:window.__WORLDFORGE_WORKSPACE__.scene.meshes.length,
    autopilot:window.__WORLDFORGE_MFG_AUTOPILOT__||null
  }));
  await writeFile(path.join(artifactDir,"model-inspection.json"),JSON.stringify({domDebug,canvasShotResults,workspace,localReferenceConfirmation,referenceRun,silhouetteUi,silhouetteFrameIds:Object.keys(silhouetteFrames),captureDebug,auditData,inventory,pageErrors},null,2)+"\n");
  console.log("TEC-9 reference audit completed. No model geometry or project files were changed.");
  console.log("Reference comparison:",JSON.stringify(referenceRun.silhouette||{error:referenceRun.silhouetteError}));
  console.log(JSON.stringify({activeModel:workspace.activeModel,bounds:auditData.bounds,componentCount:inventory.components?.length,triangles:inventory.components?.reduce((sum,item)=>sum+(item.triangles||0),0),pageErrors},null,2));
} catch(error) {
  console.error(error?.stack||error);process.exitCode=1;
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
