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
  const url = `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&editProject=${encodeURIComponent(projectId)}`;
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>window.__WORLDFORGE_WORKSPACE__?.activeModel?.id==="tec9-r4-authored-independent-v2",null,{timeout:150000});
  const checkpointPath=path.join(projectDir,"automation","checkpoint.json");
  if(existsSync(checkpointPath)){
    const checkpoint=JSON.parse(await readFile(checkpointPath,"utf8"));
    const lowPolyPath=path.join(projectDir,"automation","low-poly.glb");
    if(existsSync(lowPolyPath))checkpoint.lowPolyBase64=(await readFile(lowPolyPath)).toString("base64");
    const restored=await page.evaluate(async data=>window.__WORLDFORGE_WORKSPACE__.restoreMfgCheckpoint(data),checkpoint);
    console.log("Restored R4 MAIN checkpoint:",JSON.stringify(restored));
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
    const stage=await execute({op:"AUTOPILOT.RUN_CURRENT_STAGE"});
    let silhouette=null,silhouetteError=null;
    try{silhouette=await execute({op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"});}
    catch(error){silhouetteError=error.message;}
    return {analysis,alignment,stage,silhouette,silhouetteError,autopilot:window.__WORLDFORGE_MFG_AUTOPILOT__||null};
  });
  const inventory=await page.evaluate(async()=>{
    return await window.worldForgeCommandCenter.execute({op:"INSPECT.COMPONENT",target:"all"});
  });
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
  await writeFile(path.join(artifactDir,"model-inspection.json"),JSON.stringify({workspace,referenceRun,auditData,inventory,pageErrors},null,2)+"\n");
  for (const [label,url] of [
    ["reference-left","https://images.guns.com/prod/2021/02/15/58-TEC-9-12712-1.jpg?imwidth=700"],
    ["reference-right","https://image.invaluable.com/housePhotos/bradfordsauction/35/715335/H22021-L275871354_original.jpg"]
  ]) {
    const refPage=await context.newPage();
    const errors=[];
    refPage.on("pageerror",e=>errors.push(e.message));
    await refPage.goto(url,{waitUntil:"load",timeout:60000});
    await refPage.waitForTimeout(500);
    await refPage.screenshot({path:path.join(artifactDir,`${label}.png`),fullPage:true});
    await writeFile(path.join(artifactDir,`${label}.json`),JSON.stringify({url,title:await refPage.title(),image:await refPage.locator("img").first().evaluate(img=>({complete:img.complete,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight})).catch(()=>null),errors},null,2)+"\n");
    await refPage.close();
  }
  console.log("TEC-9 reference audit completed. No model geometry or project files were changed.");
  console.log("Reference comparison:",JSON.stringify(referenceRun.silhouette||{error:referenceRun.silhouetteError}));
  console.log(JSON.stringify({activeModel:workspace.activeModel,bounds:auditData.bounds,componentCount:inventory.components?.length,triangles:inventory.components?.reduce((sum,item)=>sum+(item.triangles||0),0),pageErrors},null,2));
} catch(error) {
  console.error(error?.stack||error);process.exitCode=1;
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
