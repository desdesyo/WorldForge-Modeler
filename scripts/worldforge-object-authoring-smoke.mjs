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
  if(pageErrors.length)failures.push("Browser page errors: "+pageErrors.join("; "));
  await page.screenshot({path:path.join(artifact,"worldforge-stool-viewport.png"),fullPage:true});
  await writeFile(path.join(artifact,"result.json"),JSON.stringify({result,expected,missing,failures,pageErrors},null,2)+"\n");
  console.log(JSON.stringify({status:failures.length?"failed":"passed",activeModelId:result.activeModelId,
    meshCount:result.execution.createdMeshes?.length||0,missing,failures,pageErrors},null,2));
  if(failures.length)throw new Error("WorldForge stool browser smoke failed: "+JSON.stringify(failures));
} catch(error){
  console.error(error?.stack||error);process.exitCode=1;
} finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
