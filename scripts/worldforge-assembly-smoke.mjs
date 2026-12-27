// Builds unrelated objects in the real Modeler through ASSEMBLY.CREATE and records evidence.
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";

const root=process.cwd(),port=4179,artifact=path.resolve("artifacts/worldforge-assembly-smoke");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json"};
const server=createServer(async(req,res)=>{
 try{
  const file=path.resolve(root,"."+decodeURIComponent((req.url||"/").split("?")[0]));
  if(!file.startsWith(root+path.sep))throw new Error("Blocked path traversal");
  res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
  res.end(await readFile(file));
 }catch(error){res.writeHead(404);res.end(String(error.message));}
});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
const objects=JSON.parse(await readFile("tests/fixtures/assembly-objects.json","utf8"));
const report={objects:[],failures:[]};
let browser;
try{
 await mkdir(artifact,{recursive:true});
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
 for(const [index,object] of objects.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  await page.goto("http://127.0.0.1:"+port+"/engine/v2/worldforge-reference.html?view=editor&wfui=1.0",{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute,null,{timeout:90000});
  const run=command=>page.evaluate(value=>window.worldForgeCommandCenter.execute(value),command);
  await run({op:"PROJECT.CREATE",modelId:"wf-assembly-qa-"+index,name:object.name});
  const created=await run({op:"ASSEMBLY.CREATE",...object});
  const audit=await run({op:"AUDIT.GEOMETRY",target:"all"});
  const framed=await run({op:"VIEW.FRAME",target:"all"});
  const save=await run({op:"PROJECT.SAVE"});
  const glb=Buffer.from(save?.glb?.base64||"","base64");
  if(created?.partCount!==object.parts.length)report.failures.push(object.name+": wrong part count");
  if(audit?.passed!==true)report.failures.push(object.name+": geometry audit failed");
  if(glb.subarray(0,4).toString("ascii")!=="glTF")report.failures.push(object.name+": no GLB");
  for(const [view,alpha,beta] of [["front",Math.PI/2,1.3],["side",0,1.3],["three-quarter",0.9,1.05],["top",Math.PI/2,0.3],["bottom",0.9,2.7]]){
   await run({op:"VIEW.SET_CAMERA",alpha,beta,radius:framed.framingRadius*1.4,target:framed.center});
   await page.locator("#view").screenshot({path:path.join(artifact,"object-"+(index+1)+"-"+view+".png")});
  }
  if(glb.length)await writeFile(path.join(artifact,"object-"+(index+1)+".glb"),glb);
  if(pageErrors.length)report.failures.push(object.name+": "+pageErrors.join("; "));
  report.objects.push({name:object.name,created,audit,glbBytes:glb.length,pageErrors});
  await page.close();
 }
}catch(error){report.failures.push(String(error?.stack||error));}
finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
await writeFile(path.join(artifact,"result.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({objects:report.objects.map(o=>({name:o.name,parts:o.created?.partCount,glbBytes:o.glbBytes})),failures:report.failures},null,2));
if(report.failures.length)process.exitCode=1;
