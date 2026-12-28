import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = process.cwd();
const output = path.resolve("artifacts/worldforge-independent-bridge");
const port = 4174;
const projectName = (process.env.WORLDFORGE_PROJECT_NAME || "SOLO — Independent Authored Project").slice(0, 120);
const projectId = (process.env.WORLDFORGE_PROJECT_ID || "").trim();
const modulePath = (process.env.WORLDFORGE_COMMAND_MODULE || "").trim();
if (!/^[a-z0-9][a-z0-9._-]{1,79}$/i.test(projectId)) throw new Error("Set WORLDFORGE_PROJECT_ID to a unique safe project ID.");
if (["tec9-r4-authored-independent-v2","tec9-r4-03","tec9-new-authored-master-r4"].includes(projectId)) throw new Error("This workflow creates new projects; it cannot overwrite accepted TEC-9 project identities.");

let commandList = [];
let commandDescriptor;
if (modulePath) {
  const absolute = path.resolve(root, modulePath);
  if (!absolute.startsWith(root + path.sep)) throw new Error("Command module must stay inside the repository.");
  const loaded = await import(pathToFileURL(absolute).href);
  if (!Array.isArray(loaded.commands) || !loaded.commands.length) throw new Error("Command module must export a non-empty commands array.");
  commandList = typeof loaded.getWorldForgeTypedCommands === "function"
    ? loaded.getWorldForgeTypedCommands()
    : loaded.commands;
  commandDescriptor = { op: "AUTHORED_COMMAND_MODULE", module: modulePath, commandCount: commandList.length };
} else {
  const commandJson = (process.env.WORLDFORGE_COMMAND_JSON || "").trim() || (await readFile("docs/navaja-game-prop-command.json","utf8")).trim();
  if (!commandJson || commandJson.length > 131072) throw new Error("Provide WORLDFORGE_COMMAND_JSON (1–131072 characters).");
  let command;
  try { command = JSON.parse(commandJson); } catch (error) { throw new Error("Invalid command JSON: " + error.message); }
  if (!command || typeof command !== "object" || Array.isArray(command) || typeof command.op !== "string") throw new Error("Expected a typed command object with string op.");
  commandDescriptor = command;
  commandList = command.op === "BATCH.RUN" ? command.commands : [command];
}
if (!Array.isArray(commandList) || !commandList.length || commandList.length > 256) throw new Error("Expected 1–256 typed authoring commands.");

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
  browser = await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
  const page = await browser.newPage({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const pageErrors = [];
  page.on("pageerror",error=>pageErrors.push(error.message));
  const url = `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0`;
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
    }
    return {mutates:true,operationCount:items.length,schema:center.schema,version:center.version};
  },commandList);

  const projectCommand={op:"PROJECT.CREATE",modelId:projectId,name:projectName};
  const projectInit=await page.evaluate(command=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command,args:{command}}),projectCommand);
  if(!projectInit||projectInit.ok===false) throw new Error("Typed project initialization failed: "+JSON.stringify(projectInit));
  const commandResult=[];
  for(let i=0;i<commandList.length;i++){
    const command=commandList[i];
    const result=await page.evaluate(value=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command:value,args:{command:value}}),command);
    if(!result||result.ok===false) throw new Error("Modeler rejected command "+(i+1)+"/"+commandList.length+" "+command.op+" "+(command.name||"")+": "+JSON.stringify(result));
    commandResult.push({index:i+1,op:command.op,name:command.name||null,ok:true});
  }
  const activeAfterCommand=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.activeModel);
  if(!activeAfterCommand?.id) throw new Error("Typed commands did not leave an active independent project model.");
  const inspection=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command:{op:"MODEL.INSPECT"},args:{command:{op:"MODEL.INSPECT"}}}));
  if(!inspection||inspection.ok===false) throw new Error("MODEL.INSPECT failed: "+JSON.stringify(inspection));
  const geometryAudit=await page.evaluate(()=>window.__WORLDFORGE_WORKSPACE__.execute({op:"run_modeler_command",command:{op:"AUDIT.GEOMETRY",target:"all"},args:{command:{op:"AUDIT.GEOMETRY",target:"all"}}}));
  if(!geometryAudit?.ok||geometryAudit.passed!==true) throw new Error("AUDIT.GEOMETRY failed: "+JSON.stringify(geometryAudit));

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
  const png=await readFile(path.join(output,"front.png"));
  await writeFile(path.join(output,"render.png"),png);
  await page.screenshot({path:path.join(output,"viewport.png"),fullPage:true});

  const saved=await page.evaluate(name=>window.__WORLDFORGE_WORKSPACE__.execute({op:"save_project",args:{name}}),projectName);
  if(!saved?.ok||!saved.id) throw new Error("Modeler-owned project save failed: "+JSON.stringify(saved));
  const exported=await page.evaluate(async()=>({glb:await window.__WORLDFORGE_WORKSPACE__.execute({op:"export_glb",args:{}}),inspection:await window.__WORLDFORGE_WORKSPACE__.execute({op:"inspect",args:{}})}));
  if(!exported.glb?.base64||exported.glb.byteLength<1000) throw new Error("Independent project GLB export failed.");
  const glb=Buffer.from(exported.glb.base64,"base64");
  if(glb.subarray(0,4).toString()!=="glTF") throw new Error("Exported file is not a valid GLB.");
  await writeFile(path.join(output,"model.glb"),glb);
  const report={schema:"solo.worldforge.independent-command-bridge/v1",status:pageErrors.length?"failed":"passed",projectName,projectId,localProject:saved,initial,command:commandDescriptor,audit,projectInit,commandResult,inspection,geometryAudit,renderEvidence,model:exported.inspection,meshCount:inspection?.meshes?.length??null,glbBytes:glb.length,renderBytes:png.length,pageErrors,protectedR4Touched:false,geometryChangedOnlyThroughTypedCommands:true};
  if(pageErrors.length) throw new Error("Browser page errors: "+pageErrors.join("; "));
  await writeFile(path.join(output,"result.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));
} catch(error) {
  await writeFile(path.join(output,"failure.txt"),error?.stack||String(error)).catch(()=>{});
  throw error;
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
