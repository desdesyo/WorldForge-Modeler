import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";

const root=process.cwd(),port=4176,artifact=path.resolve("artifacts/worldforge-object-authoring-smoke");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json"};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent((req.url||"/").split("?")[0]);
    const file=path.resolve(root,"."+pathname);
    if(!file.startsWith(root+path.sep))throw new Error("Blocked path traversal");
    const body=await readFile(file);
    res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
    res.end(body);
  }catch(error){res.writeHead(404);res.end(String(error.message));}
});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
let browser;
try{
  await mkdir(artifact,{recursive:true});
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  const response=await page.goto("http://127.0.0.1:"+port+"/engine/v2/worldforge-reference.html?view=editor&wfui=1.0",{
    waitUntil:"domcontentloaded",timeout:90000
  });
  if(!response?.ok())throw new Error("Modeler page returned HTTP "+response?.status());
  await page.waitForFunction(()=>document.documentElement.classList.contains("editor-mode")&&
    !!window.__WORLDFORGE_WORKSPACE__&&!!window.worldForgeCommandCenter?.execute,null,{timeout:90000});
  const modelId="wf-stool-capstone-smoke";
  const created=await page.evaluate(modelId=>window.worldForgeCommandCenter.execute({
    op:"PROJECT.CREATE",modelId,name:"Disposable WorldForge stool capstone"
  }),modelId);
  if(!created?.ok||created.modelId!==modelId)throw new Error("Could not create isolated stool project: "+JSON.stringify(created));
  await page.locator("#drawerHeader").click();
  await page.locator("#productionAgentPrompt").waitFor({state:"visible",timeout:10000});
  const request="Create a complete, recognizable wooden workshop stool as a real editable 3D model. It must have a thick square wooden seat, four separate sturdy legs, and four horizontal support rails connecting the legs. Use believable proportions, slightly softened edges, coherent wood materials, and clean solid geometry. Build the actual scene geometry in the Modeler, not a text description or placeholder. When finished, inspect the model, correct any obvious geometry or proportion defects, and leave the complete stool active in the workspace.";
  await page.locator("#productionAgentPrompt").fill(request);
  await page.locator("#runProductionAgent").click();
  await page.waitForFunction(()=>["authored-awaiting-visual-review","failed","needs_input"].includes(
    window.__WORLDFORGE_PRODUCTION_AGENT__?.status
  ),null,{timeout:90000});
  if(await page.locator("#toolDrawer").evaluate(el=>el.classList.contains("open"))) await page.locator("#drawerHeader").click();
  const cameraResult=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:0.92,beta:0.92,radius:2.55,target:{x:0,y:0.29,z:0}}));
  if(!cameraResult?.ok)throw new Error("Could not set the stool inspection camera: "+JSON.stringify(cameraResult));
  const result=await page.evaluate(()=>{
    const agent=window.__WORLDFORGE_PRODUCTION_AGENT__||{};
    const execution=agent.execution||{};
    const state=window.__WORLDFORGE_LAST_EXECUTION_STATE__||{};
    const root=window.__WORLDFORGE_REFERENCE__?.activeModelRoot;
    return {
      status:agent.status,request:agent.request,error:agent.error||null,
      geometryGenerated:agent.geometryGenerated===true,
      execution:{status:execution.status,completed:execution.completed,createdMeshes:execution.createdMeshes,
        sceneReport:execution.sceneReport,geometryReport:execution.geometryReport,blockers:execution.blockers||[]},
      saveResult:agent.saveResult||null,
      activeModelId:window.__WORLDFORGE_WORKSPACE__?.activeModel?.id||null,
      meshNames:root?.getChildMeshes?.(false)?.map(mesh=>mesh.name)||[],
      meshSurfaceAudit:(root?.getChildMeshes?.(false)||[]).map(mesh=>{
        const positions=mesh.getVerticesData("position")||[],indices=mesh.getIndices()||[];
        const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
        for(let i=0;i<positions.length;i+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],positions[i+axis]);max[axis]=Math.max(max[axis],positions[i+axis]);}
        const center=min.map((value,axis)=>(value+max[axis])/2);
        let outward=0,inward=0,flat=0;
        for(let i=0;i<indices.length;i+=3){
          const ids=[indices[i],indices[i+1],indices[i+2]],p=ids.map(id=>[positions[id*3],positions[id*3+1],positions[id*3+2]]);
          const u=p[1].map((v,a)=>v-p[0][a]),v=p[2].map((v,a)=>v-p[0][a]);
          const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
          const c=[0,1,2].map(axis=>(p[0][axis]+p[1][axis]+p[2][axis])/3);
          const dot=n.reduce((sum,value,axis)=>sum+value*(c[axis]-center[axis]),0);
          if(dot>1e-12)outward++;else if(dot< -1e-12)inward++;else flat++;
        }
        const materials=mesh.material?.subMaterials?.length?mesh.material.subMaterials:[mesh.material];
        return {name:mesh.name,triangleCount:indices.length/3,outward,inward,flat,materials:materials.filter(Boolean).map(material=>({
          name:material.name,alpha:material.alpha,transparencyMode:material.transparencyMode,
          backFaceCulling:material.backFaceCulling,forceDepthWrite:material.forceDepthWrite,
          useAlphaFromAlbedoTexture:material.useAlphaFromAlbedoTexture,
          useAlphaFromDiffuseTexture:material.useAlphaFromDiffuseTexture,hasOpacityTexture:!!material.opacityTexture
        })),hasVertexAlpha:mesh.hasVertexAlpha,visibility:mesh.visibility,isVisible:mesh.isVisible};
      }),
      sceneAudit:state.audit||null
    };
  });
  const expected=["stool_seat","stool_leg_front_left","stool_leg_front_right","stool_leg_rear_left","stool_leg_rear_right",
    "stool_rail_front","stool_rail_rear","stool_rail_left","stool_rail_right"];
  const missing=expected.filter(name=>!result.meshNames.includes(name));
  const failures=[];
  if(result.status!=="authored-awaiting-visual-review")failures.push("Production Agent did not reach authored-awaiting-visual-review.");
  if(!result.geometryGenerated)failures.push("Production Agent did not confirm geometry creation.");
  if(result.execution.completed!==true)failures.push("Typed scene execution did not complete.");
  if(result.execution.createdMeshes?.length!==9)failures.push("Expected nine editable meshes.");
  if(result.execution.sceneReport?.passed!==true)failures.push("Live scene graph inspection failed.");
  if(result.execution.geometryReport?.passed!==true)failures.push("Live geometry audit failed.");
  if(result.saveResult?.ok!==true)failures.push("Project save was not confirmed.");
  if(result.activeModelId!==modelId)failures.push("The stool project is not active.");
  if(missing.length)failures.push("Missing scene meshes: "+missing.join(", "));
  if(result.meshSurfaceAudit?.length!==9)failures.push("Expected nine read-only mesh surface/material audits.");
  for(const audit of result.meshSurfaceAudit||[]){
    if(audit.triangleCount<1||audit.inward>0||audit.flat>0)failures.push("Incorrect outward face winding in "+audit.name+": "+JSON.stringify({outward:audit.outward,inward:audit.inward,flat:audit.flat}));
    if(audit.hasVertexAlpha||audit.visibility!==1||audit.isVisible===false)failures.push("Mesh visibility/vertex-alpha defect in "+audit.name+".");
    for(const material of audit.materials){
      if(material.alpha!==1||material.transparencyMode!==0||material.backFaceCulling!==true||material.forceDepthWrite!==true||
        material.useAlphaFromAlbedoTexture===true||material.useAlphaFromDiffuseTexture===true||material.hasOpacityTexture){
        failures.push("Non-opaque or incorrectly culled material on "+audit.name+": "+JSON.stringify(material));
      }
    }
    if(!audit.materials.length)failures.push("Missing authored material on "+audit.name+".");
  }
  if(pageErrors.length)failures.push("Browser page errors: "+pageErrors.join("; "));
  const glbBytes=Buffer.from(result.saveResult?.glb?.base64||"","base64");
  const glbMagic=glbBytes.subarray(0,4).toString("ascii");
  const glbVerified=glbMagic==="glTF"&&glbBytes.length>1024;
  if(!glbVerified)failures.push("PROJECT.SAVE did not return a valid GLB binary.");
  const checkpointVerified=result.saveResult?.checkpoint?.schemaVersion===1&&result.saveResult?.checkpoint?.modelId===modelId;
  if(!checkpointVerified)failures.push("PROJECT.SAVE did not return a matching project checkpoint.");
  const views=[
    ["front",Math.PI/2,0.92],["front-left",Math.PI/4,0.92],["left",0,0.92],
    ["rear-left",-Math.PI/4,0.92],["rear",-Math.PI/2,0.92],["rear-right",-3*Math.PI/4,0.92],
    ["right",Math.PI,0.92],["front-right",3*Math.PI/4,0.92],
    ["top",Math.PI/2,0.24],["top-left",Math.PI/4,0.24],["bottom",Math.PI/2,2.88],
    ["low-front",Math.PI/2,1.72],["high-front",Math.PI/2,0.68],["top-rear",-Math.PI/2,0.32]
  ];
  for(let index=0;index<views.length;index++){
    const [name,alpha,beta]=views[index];
    const camera=await page.evaluate(({alpha,beta})=>window.worldForgeCommandCenter.execute({
      op:"VIEW.SET_CAMERA",alpha,beta,radius:2.55,target:{x:0,y:0.29,z:0}
    }),{alpha,beta});
    if(!camera?.ok){failures.push("Camera view "+name+" failed: "+JSON.stringify(camera));break;}
    await page.locator("#view").screenshot({path:path.join(artifact,"view-"+String(index+1).padStart(2,"0")+"-"+name+".png")});
  }
  const front=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:0.92,beta:0.92,radius:2.55,target:{x:0,y:0.29,z:0}}));
  if(!front?.ok)failures.push("Could not restore the primary three-quarter camera.");
  const finalSave=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"PROJECT.SAVE"}));
  if(!finalSave?.ok)failures.push("Final camera/project save was not confirmed.");
  result.glbEvidence={verified:glbVerified,magic:glbMagic,byteLength:glbBytes.length,filename:result.saveResult?.glb?.filename||null};
  result.checkpointVerified=checkpointVerified;
  result.finalSaveConfirmed=finalSave?.ok===true;
  await page.screenshot({path:path.join(artifact,"worldforge-stool-viewport.png"),fullPage:true});
  await writeFile(path.join(artifact,"result.json"),JSON.stringify({result,expected,missing,failures,pageErrors,viewCount:views.length},null,2)+"\n");
  console.log(JSON.stringify({status:failures.length?"failed":"passed",activeModelId:result.activeModelId,
    meshCount:result.execution.createdMeshes?.length||0,glb:result.glbEvidence,checkpointVerified:result.checkpointVerified,
    viewCount:views.length,missing,failures,pageErrors},null,2));
  if(failures.length)throw new Error("WorldForge stool browser smoke failed: "+JSON.stringify(failures));
} catch(error){
  console.error(error?.stack||error);process.exitCode=1;
} finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
