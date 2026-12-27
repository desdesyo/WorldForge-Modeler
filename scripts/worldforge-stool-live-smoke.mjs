import {chromium} from "playwright";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import path from "node:path";

const base="https://desdesyo.github.io/WorldForge-Modeler/engine/v2/worldforge-reference.html";
const scenarios=[
 {name:"viewer",url:base+"?view=picker&wfui=1.0&project=worldforge-stool-01",expectedId:"shared:worldforge-stool-01"},
 {name:"editor",url:base+"?view=editor&wfui=1.0&editProject=worldforge-stool-01",expectedId:"worldforge-stool-01"}
];
const artifact=path.resolve("artifacts/worldforge-stool-live-smoke");
const expectedParts=["stool_seat","stool_leg_front_left","stool_leg_front_right","stool_leg_rear_left","stool_leg_rear_right",
 "stool_rail_front","stool_rail_rear","stool_rail_left","stool_rail_right"];
await mkdir(artifact,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
const failures=[],reports=[];
try{
 for(const scenario of scenarios){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const pageErrors=[],consoleErrors=[],failedRequests=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text());});
  page.on("requestfailed",request=>failedRequests.push({url:request.url(),error:request.failure()?.errorText||"failed"}));
  let response=null,loaded=false,lastError=null;
  for(let attempt=0;attempt<3&&!loaded;attempt++){
   try{
    response=await page.goto(scenario.url,{waitUntil:"domcontentloaded",timeout:30000});
    if(response?.status()!==200)throw new Error("HTTP "+response?.status());
    await page.waitForFunction(({expectedId,expectedParts})=>{
     const model=window.__WORLDFORGE_WORKSPACE__?.activeModel;
     const root=window.__WORLDFORGE_REFERENCE__?.activeModelRoot;
     if(model?.id!==expectedId||!root)return false;
     const renderable=root.getChildMeshes(false).filter(mesh=>mesh&&!mesh.isDisposed?.()&&
      (mesh.getTotalVertices?.()||0)>0&&(mesh.getTotalIndices?.()||0)>=3);
     return renderable.length===expectedParts.length&&expectedParts.every(name=>renderable.some(mesh=>mesh.name===name));
    },{expectedId:scenario.expectedId,expectedParts}, {timeout:30000});
    loaded=true;
   }catch(error){
    lastError=error?.message||String(error);
    const diagnostics=await page.evaluate(()=>({
     modelId:window.__WORLDFORGE_WORKSPACE__?.activeModel?.id||null,
     meshCount:window.__WORLDFORGE_WORKSPACE__?.activeModel?.meshCount||0,
     viewerStatus:document.querySelector("#viewerLoadStatus")?.textContent||null,
     sharedStatus:document.querySelector("#sharedProjectStatus")?.textContent||null,
     title:document.title,body:(document.body?.innerText||"").slice(0,1000)
    })).catch(()=>null);
    console.log(JSON.stringify({scenario:scenario.name,attempt:attempt+1,httpStatus:response?.status(),url:page.url(),lastError,diagnostics,consoleErrors,failedRequests:failedRequests.slice(-8)}));
    await page.waitForTimeout(3000);
   }
  }
  if(!loaded){failures.push(scenario.name+" page/model did not become ready: "+lastError);await page.close();continue;}
  const audit=await page.evaluate(()=>{
   const model=window.__WORLDFORGE_WORKSPACE__?.activeModel||null;
   const root=window.__WORLDFORGE_REFERENCE__?.activeModelRoot||null;
   const allMeshes=root?.getChildMeshes?.(false)||[];
   // Babylon GLB import may include a non-renderable __root__/container mesh.
   // Acceptance counts the nine actual editable geometry parts, not loader containers.
   const meshes=allMeshes.filter(mesh=>mesh&&!mesh.isDisposed?.()&&
    (mesh.getTotalVertices?.()||0)>0&&(mesh.getTotalIndices?.()||0)>=3);
   const meshAudit=meshes.map(mesh=>{
    const positions=mesh.getVerticesData("position")||[],indices=mesh.getIndices()||[],normals=mesh.getVerticesData("normal")||[];
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<positions.length;i+=3)for(let axis=0;axis<3;axis++){lo[axis]=Math.min(lo[axis],positions[i+axis]);hi[axis]=Math.max(hi[axis],positions[i+axis]);}
    const center=lo.map((value,axis)=>(value+hi[axis])/2);let normalOutward=0,normalInward=0,normalFlat=0;
    for(let i=0;i<indices.length;i+=3){
     const ids=[indices[i],indices[i+1],indices[i+2]],p=ids.map(id=>[positions[id*3],positions[id*3+1],positions[id*3+2]]);
     const c=[0,1,2].map(axis=>(p[0][axis]+p[1][axis]+p[2][axis])/3);
     const avg=[0,1,2].map(axis=>ids.reduce((sum,id)=>sum+normals[id*3+axis],0)/3);
     const dot=avg.reduce((sum,value,axis)=>sum+value*(c[axis]-center[axis]),0);
     if(dot>1e-12)normalOutward++;else if(dot< -1e-12)normalInward++;else normalFlat++;
    }
    const materials=mesh.material?.subMaterials?.length?mesh.material.subMaterials:[mesh.material];
    return {name:mesh.name,triangles:indices.length/3,normalOutward,normalInward,normalFlat,
     hasVertexAlpha:mesh.hasVertexAlpha,visibility:mesh.visibility,isVisible:mesh.isVisible,
     materials:materials.filter(Boolean).map(material=>({name:material.name,alpha:material.alpha,transparencyMode:material.transparencyMode,
      backFaceCulling:material.backFaceCulling,forceDepthWrite:material.forceDepthWrite,
      useAlphaFromAlbedoTexture:material.useAlphaFromAlbedoTexture,useAlphaFromDiffuseTexture:material.useAlphaFromDiffuseTexture,
      hasOpacityTexture:!!material.opacityTexture}))};
   });
   return {modelId:model?.id||null,workspaceChildMeshCount:model?.meshCount||0,renderableMeshCount:meshes.length,
    nonRenderableChildren:allMeshes.filter(mesh=>!mesh||!mesh.getTotalVertices?.()||!mesh.getTotalIndices?.()).map(mesh=>mesh?.name||"(unnamed)"),
    names:meshes.map(mesh=>mesh.name),meshAudit};
  });
  if(audit.modelId!==scenario.expectedId)failures.push(scenario.name+" wrong active model id: "+audit.modelId);
  if(audit.renderableMeshCount!==9||audit.meshAudit.length!==9)failures.push(scenario.name+" expected nine renderable editable mesh parts; found "+audit.renderableMeshCount+".");
  for(const name of expectedParts)if(!audit.names.includes(name))failures.push(scenario.name+" missing "+name);
  for(const mesh of audit.meshAudit){
   if(mesh.normalOutward!==mesh.triangles||mesh.normalInward||mesh.normalFlat)failures.push(scenario.name+" inward normals on "+mesh.name+": "+JSON.stringify(mesh));
   if(mesh.hasVertexAlpha||mesh.visibility!==1||mesh.isVisible===false)failures.push(scenario.name+" visibility/vertex-alpha defect on "+mesh.name);
   if(!mesh.materials.length)failures.push(scenario.name+" missing material on "+mesh.name);
   for(const material of mesh.materials)if(material.alpha!==1||material.transparencyMode!==0||material.backFaceCulling!==true||
    material.forceDepthWrite!==true||material.useAlphaFromAlbedoTexture===true||material.useAlphaFromDiffuseTexture===true||material.hasOpacityTexture)
    failures.push(scenario.name+" non-opaque material on "+mesh.name+": "+JSON.stringify(material));
  }
  if(pageErrors.length)failures.push(scenario.name+" browser errors: "+pageErrors.join("; "));
  const view=page.locator("#view"),box=await view.boundingBox();
  if(!box||box.width<120||box.height<120)failures.push(scenario.name+" viewport is not usable on mobile.");
  let orbitChanged=false,orbitEvidence=null;
  if(box){
   // In editor mode the expanded tool drawer overlays the lower half of the canvas.
   // Drag above that overlay instead of sending pointer events to the drawer.
   const drawer=await page.locator("#toolDrawer").boundingBox().catch(()=>null);
   const startX=box.x+box.width*.56;
   const startY=Math.min(box.y+box.height*.52,drawer?drawer.y-36:box.y+box.height*.52);
   if(startY<box.y+90)failures.push(scenario.name+" has no unobstructed canvas area for orbit interaction.");
   const cameraBefore=await page.evaluate(()=>{const c=window.__WORLDFORGE_REFERENCE__?.camera;return c?{alpha:c.alpha,beta:c.beta,radius:c.radius}:null;});
   const before=await view.screenshot();
   await page.mouse.move(startX,startY);
   await page.mouse.down();
   await page.mouse.move(startX+box.width*.19,startY+Math.min(36,box.height*.05),{steps:12});
   await page.mouse.up();
   await page.waitForTimeout(500);
   const cameraAfter=await page.evaluate(()=>{const c=window.__WORLDFORGE_REFERENCE__?.camera;return c?{alpha:c.alpha,beta:c.beta,radius:c.radius}:null;});
   const after=await view.screenshot();
   const imageChanged=createHash("sha256").update(before).digest("hex")!==createHash("sha256").update(after).digest("hex");
   const cameraChanged=!!cameraBefore&&!!cameraAfter&&
    (Math.abs(cameraAfter.alpha-cameraBefore.alpha)>1e-4||Math.abs(cameraAfter.beta-cameraBefore.beta)>1e-4);
   orbitChanged=cameraChanged;
   orbitEvidence={startX,startY,drawerTop:drawer?.y??null,cameraBefore,cameraAfter,cameraChanged,imageChanged};
   if(!orbitChanged)failures.push(scenario.name+" viewport camera did not respond to drag orbit: "+JSON.stringify(orbitEvidence));
  }
  await page.screenshot({path:path.join(artifact,scenario.name+"-390x844.png"),fullPage:true});
  await view.screenshot({path:path.join(artifact,scenario.name+"-viewport.png")});
  reports.push({name:scenario.name,url:scenario.url,httpStatus:response?.status(),audit,orbitChanged,orbitEvidence,pageErrors,consoleErrors,failedRequests});
  await page.close();
 }
 const summary={status:failures.length?"failed":"passed",reports,failures};
 await writeFile(path.join(artifact,"result.json"),JSON.stringify(summary,null,2)+"\n");
 console.log(JSON.stringify(summary,null,2));
 if(failures.length)throw new Error("WorldForge stool live publication acceptance failed.");
}finally{await browser.close();}
