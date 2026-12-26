import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";
const root=process.cwd(),port=4175,artifact=path.resolve("artifacts/worldforge-natural-language-smoke");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json"};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent((req.url||"/").split("?")[0]);
  const file=path.resolve(root,"."+pathname);
  if(!file.startsWith(root+path.sep))throw new Error("Blocked path traversal");
  const body=await readFile(file);res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});res.end(body);
 }catch(error){res.writeHead(404);res.end(String(error.message));}
});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
let browser;
try{
 await mkdir(artifact,{recursive:true});
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const pageErrors=[];page.on("pageerror",error=>pageErrors.push(error.message));
 const url="http://127.0.0.1:"+port+"/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&debugSilhouette=1";
 const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:90000});
 if(!response?.ok())throw new Error("Modeler page returned HTTP "+response?.status());
 await page.waitForFunction(()=>document.documentElement.classList.contains("editor-mode")&&!!window.__WORLDFORGE_WORKSPACE__&&!!window.worldForgeCommandCenter?.execute,null,{timeout:90000});
 const created=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"PROJECT.CREATE",modelId:"wf-natural-language-smoke",name:"Disposable natural-language smoke"}));
 if(!created?.ok)throw new Error("Could not create disposable smoke project: "+JSON.stringify(created));
 await page.locator("#drawerHeader").click();
 await page.locator("#productionAgentPrompt").waitFor({state:"visible",timeout:10000});
 await page.locator("#productionAgentPrompt").fill("Сделай деревянный стол с четырьмя ножками и поперечиной");
 await page.locator("#runProductionAgent").click();
 await page.waitForFunction(()=>["completed","failed","needs_input"].includes(window.__WORLDFORGE_PRODUCTION_AGENT__?.status),null,{timeout:90000});
 const result=await page.evaluate(()=>{
  const state=window.__WORLDFORGE_LAST_EXECUTION_STATE__||{};
  return {
   status:window.__WORLDFORGE_PRODUCTION_AGENT__?.status,
   request:window.__WORLDFORGE_PRODUCTION_AGENT__?.request,
   error:window.__WORLDFORGE_PRODUCTION_AGENT__?.error||null,
   critique:state.critique||null,
   audit:state.audit||null,
   camera:state.camera||null,
   names:window.__WORLDFORGE_REFERENCE__?.activeModelRoot?.getChildMeshes?.(false)?.map(mesh=>mesh.name)||[],
   activeModelId:window.__WORLDFORGE_WORKSPACE__?.activeModel?.id||null
  };
 });
 const expected=["Столешница","Левая передняя ножка","Правая передняя ножка","Левая задняя ножка","Правая задняя ножка","Поперечина"];
 const missing=expected.filter(name=>!result.names.includes(name));
 if(result.status!=="completed"||result.critique?.passed!==true||!result.audit?.passed||!result.camera||result.camera.beta>=Math.PI/2||missing.length)throw new Error("Natural-language browser smoke failed: "+JSON.stringify({result,missing,pageErrors}));
 await page.screenshot({path:path.join(artifact,"worldforge-natural-language-table.png"),fullPage:true});
 await import("node:fs/promises").then(fs=>fs.writeFile(path.join(artifact,"result.json"),JSON.stringify({...result,expected,pageErrors},null,2)+"\n"));
 console.log(JSON.stringify({status:"passed",activeModelId:result.activeModelId,components:expected.length,triangles:result.audit.reports.filter(item=>expected.includes(item.mesh)).reduce((sum,item)=>sum+item.triangles,0),pageErrors},null,2));
 if(pageErrors.length)throw new Error("Browser page errors: "+pageErrors.join("; "));
}catch(error){console.error(error?.stack||error);process.exitCode=1;}
finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
