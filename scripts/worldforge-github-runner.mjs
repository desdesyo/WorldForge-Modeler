import { createServer } from "node:http";
import { readFile, writeFile, mkdir, copyFile, access, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { planWorldForgeProduction } from "../engine/v2/worldforge-production-agent.mjs";
import { executeWorldForgeSceneAuthoringPlan } from "../engine/v2/worldforge-scene-authoring-runner.mjs";

const repository = process.env.GITHUB_REPOSITORY || "desdesyo/WorldForge-Modeler";
const projectId = (process.env.WORLDFORGE_PROJECT_ID || "").trim();
if (!/^[a-z0-9][a-z0-9._-]{1,79}$/i.test(projectId)) throw new Error("Set WORLDFORGE_PROJECT_ID to the existing shared project you intend to edit.");
const isTec9ReferenceCopy = process.env.WORLDFORGE_RUN_MODE === "tec9-reference-copy";
if (isTec9ReferenceCopy && projectId !== "tec9-r4-authored-independent-v2") throw new Error("TEC-9 reference-copy workflow can only target its dedicated TEC-9 project.");
const projectDir = path.resolve("engine/v2/generated/worldforge-projects", projectId);
const automationDir = path.join(projectDir, "automation");
const checkpointFile = path.join(automationDir, "checkpoint.json");
const lowPolyFile = path.join(automationDir, "low-poly.glb");
const artifactDir = path.resolve("artifacts/worldforge-project", projectId);
const metadataFile = path.join(projectDir, "metadata.json");
const indexFile = path.resolve("engine/v2/generated/worldforge-projects/index.json");
const port = 4173;
const serverRequests = [];
const mime = new Map([
  [".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"], [".glb", "model/gltf-binary"],
  [".png", "image/png"], [".jpg", "image/jpeg"], [".svg", "image/svg+xml"],
  [".woff2", "font/woff2"]
]);
const safePath = (urlPath) => {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const resolved = path.resolve(process.cwd(), "." + decoded);
  if (!resolved.startsWith(process.cwd() + path.sep)) throw new Error("Blocked path traversal.");
  return resolved;
};
const server = createServer(async (req, res) => {
  try {
    const requested = req.url === "/" ? "/engine/v2/worldforge-reference.html" : req.url;
    const file = safePath(requested);
    const body = await readFile(file);
    serverRequests.push({url:req.url,status:200,bytes:body.length});
    res.writeHead(200, { "Content-Type": mime.get(path.extname(file)) || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch (error) {
    serverRequests.push({url:req.url,status:404,error:error?.message||String(error)});
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});
await new Promise(resolve => server.listen(port, "127.0.0.1", resolve));

let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--no-proxy-server", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("dialog", dialog => {
    const authoringApproval = /Подтверждаешь/.test(dialog.message());
    const fixtureMayApprove = process.env.WORLDFORGE_TEST_FIXTURE === "true" && process.env.WORLDFORGE_APPROVE_REFERENCE_STAGE === "true";
    if (authoringApproval && fixtureMayApprove) dialog.accept();
    else dialog.dismiss();
  });
  if (process.env.WORLDFORGE_TEST_FIXTURE === "true") await page.addInitScript(() => { window.__WORLDFORGE_TEST_FIXTURE__ = true; });
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("requestfailed", request => failedRequests.push({url:request.url(),error:request.failure()?.errorText||"unknown"}));
  const fixtureMode = process.env.WORLDFORGE_TEST_FIXTURE === "true";
  const url = fixtureMode ? `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&debugSilhouette=1` : `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?view=editor&wfui=1.0&editProject=${encodeURIComponent(projectId)}&debugSilhouette=1`;
  const smoke = await fetch(url);
  const smokeBody = await smoke.text();
  console.log("WorldForge local HTTP smoke:", JSON.stringify({status:smoke.status,contentType:smoke.headers.get("content-type"),bytes:smokeBody.length,hasTitle:smokeBody.includes("SOLO — Универсальный синий 3D-модельер")}));
  if (!smoke.ok || !smokeBody.includes("<html")) throw new Error("Local WorldForge HTTP server did not return the modeler document.");
  console.log("Opening selected shared WorldForge project:", projectId, url);
  const navigationResponse = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  console.log("WorldForge navigation response:", JSON.stringify({status:navigationResponse?.status()??null,url:page.url(),contentType:navigationResponse?.headers()?.["content-type"]??null}));
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains("editor-mode") && !!window.__WORLDFORGE_WORKSPACE__ && !!window.worldForgeCommandCenter?.execute, null, { timeout: 90000 });
  } catch (error) {
    const startup = await page.evaluate(() => ({
      url:location.href,
      documentUrl:document.URL,
      html:(document.documentElement?.outerHTML||"").slice(0,1800),
      readyState:document.readyState,
      editorMode:document.documentElement.classList.contains("editor-mode"),
      babylon:!!window.BABYLON,
      workspace:!!window.__WORLDFORGE_WORKSPACE__,
      commandCenter:!!window.worldForgeCommandCenter?.execute,
      componentApi:!!window.worldForgeComponentSelectionApi,
      bodyText:(document.body?.innerText||"").slice(0,1800),
      moduleScripts:[...document.querySelectorAll('script[type="module"]')].map(script=>({src:script.src||"inline",loaded:script.dataset.loaded||null})),
      resources:performance.getEntriesByType("resource").filter(item=>/worldforge|babylon/i.test(item.name)).slice(-30).map(item=>({name:item.name,duration:Math.round(item.duration),size:item.transferSize||0}))
    }));
    throw new Error(error.message+"; startup diagnostics="+JSON.stringify({startup,pageErrors,consoleErrors,failedRequests:failedRequests.slice(-30),serverRequests:serverRequests.slice(-30)}));
  }
  if (fixtureMode) {
    const created = await page.evaluate(id => window.worldForgeCommandCenter.execute({ op:"PROJECT.CREATE", modelId:id, name:"Disposable WorldForge Geometry Fixture Session" }), projectId);
    if (!created?.ok || created.modelId !== projectId) throw new Error("Could not create disposable typed fixture session: " + JSON.stringify(created));
  }
  try {
    await page.waitForFunction(id => window.__WORLDFORGE_WORKSPACE__?.activeModel?.id === id, projectId, { timeout: 90000 });
  } catch (error) {
    const loadState = await page.evaluate(() => ({
      activeModel: window.__WORLDFORGE_WORKSPACE__?.activeModel || null,
      loadStatus: document.getElementById("viewerLoadStatus")?.innerText || "",
      projectStatus: document.getElementById("worldForgeSharedProjectStatus")?.innerText || "",
      bodyText: (document.body?.innerText || "").slice(0, 1200)
    }));
    throw new Error(error.message + "; shared project load diagnostics=" + JSON.stringify(loadState));
  }
  const active = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel);
  if (!active?.id || active.id !== projectId) throw new Error(`Wrong model opened: ${active?.id || "no active model"}`);
  if (!await page.evaluate(() => !!window.worldForgeCommandCenter?.execute)) throw new Error("Existing WorldForge command center is unavailable.");



  let checkpoint = null;
  if (!fixtureMode && existsSync(checkpointFile)) {
    checkpoint = JSON.parse(await readFile(checkpointFile, "utf8"));
    if (existsSync(lowPolyFile)) checkpoint.lowPolyBase64 = (await readFile(lowPolyFile)).toString("base64");
    const restored = await page.evaluate(async data => window.worldForgeCommandCenter.execute({ op: "PROJECT.CHECKPOINT.RESTORE", checkpoint: data }), checkpoint);
    if (!restored?.ok || restored.modelId !== projectId) throw new Error("Typed checkpoint restore did not confirm the selected project.");
    console.log("Restored MAIN checkpoint through typed command:", JSON.stringify({ modelId: restored.modelId, restored: restored.restored }));
  }

  const profile = fixtureMode ? { projectId, sourceOfTruth:"disposable-fixture" } : await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.automationProfile);
  if (!fixtureMode && (profile?.schema !== "solo.worldforge.automation/v1" || profile.projectId !== projectId || profile.sourceOfTruth !== "main")) {
    throw new Error("The WorldForge modeler does not expose the selected project MAIN automation contract.");
  }
  const before = fixtureMode ? null : await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspectAutomation());
  console.log("Selected WorldForge automation profile:", JSON.stringify(profile));
  if (!fixtureMode) console.log("Autopilot before:", JSON.stringify({ currentStage: before.currentStage, completed: before.completed, total: before.total, pendingChecks: before.pendingChecks?.map(x => x.id) }));
  if (fixtureMode) {
    await runGeometryFixtureTest({ page, pageErrors, checkpoint });
  } else {
  const commandFile = (process.env.WORLDFORGE_COMMAND_FILE || "").trim();
  const resolvedCommandFile = commandFile ? path.resolve(process.cwd(), commandFile) : null;
  if (resolvedCommandFile && !resolvedCommandFile.startsWith(process.cwd() + path.sep)) throw new Error("WORLDFORGE_COMMAND_FILE must remain inside the checked-out repository.");
  const commandJson = resolvedCommandFile ? (await readFile(resolvedCommandFile, "utf8")).trim() : (process.env.WORLDFORGE_COMMAND_JSON || "").trim();
  if (commandJson) {
    await runDirectModelerCommand({ page, before, profile, pageErrors, commandJson });
  } else if (process.env.WORLDFORGE_RUN_MODE === "tec9-reference-copy") {
    await runTec9ReferenceCopy({ page, context, pageErrors, before, profile });
  } else {
    const cycle = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.runAutomationStage());
    if (cycle.status === "complete") {
      console.log("All stages already complete. No model changes needed.");
      await writeSummary({ status: "complete", before, pageErrors });
      process.exitCode = 0;
    } else if (cycle.status === "awaiting-user") {
      console.log("Safe stop at modeler-owned manual approval gate:", cycle.before.currentStage);
      await writeSummary({ status: "awaiting-user", before: cycle.before, pageErrors });
      process.exitCode = 0;
    } else if (cycle.status === "stage-passed") {
      const model = await page.evaluate(async () => {
        const saved = await window.worldForgeCommandCenter.execute({ op: "PROJECT.SAVE" });
        if (!saved?.ok) throw new Error("Typed PROJECT.SAVE failed.");
        return { glb: saved.glb, checkpoint: saved.checkpoint, metadata: saved.metadata };
      });
      if (model.checkpoint.modelId !== profile.projectId || !model.glb?.base64) throw new Error("Checkpoint export does not match the selected project.");
      await persistMainCheckpoint({ model, after: cycle.after, before: cycle.before, result: cycle.result, pageErrors });
      await writeSummary({ status: "stage-saved", before: cycle.before, after: cycle.after, result: cycle.result, pageErrors });
      if (!profile.manualGates.includes(cycle.after.currentStage) && cycle.after.currentStage !== "complete") {
        await dispatchNextRun();
        console.log("Next single-stage run queued by the pinned WorldForge runner.");
      } else {
        console.log("Runner paused at modeler-owned approval gate:", cycle.after.currentStage);
      }
    } else {
      throw new Error("Unknown WorldForge automation cycle status: " + cycle.status);
    }
  }
  }
} catch (error) {
  console.error(error?.stack || error);
  await writeSummary({ status: "failed", error: error?.message || String(error), pageErrors: [] }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}


async function runGeometryFixtureTest({ page, pageErrors, checkpoint }) {
  const artifact = path.resolve("artifacts/worldforge-geometry-fixture");
  await mkdir(artifact, { recursive: true });
  const fixture = await page.evaluate(async () => {
    const B = window.BABYLON, scene = window.__WORLDFORGE_WORKSPACE__.scene;
    if (!B?.GLTF2Export?.GLBAsync) throw new Error("Babylon GLB exporter is unavailable.");
    const root = new B.TransformNode("WF_GEOMETRY_TEST_FIXTURE", scene);
    const positions = [-.5,-.5,-.5, .5,-.5,-.5, .5,.5,-.5, -.5,.5,-.5, -.5,-.5,.5, .5,-.5,.5, .5,.5,.5, -.5,.5,.5];
    const indices = [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
    const create = (name, position) => {
      const mesh = new B.Mesh(name, scene), data = new B.VertexData();
      data.positions = positions.slice(); data.indices = indices.slice();
      const normals = []; B.VertexData.ComputeNormals(data.positions, data.indices, normals); data.normals = normals;
      data.applyToMesh(mesh, true); mesh.parent = root; mesh.position.set(position.x, position.y, position.z); mesh.isPickable = true;
      return mesh;
    };
    create("WF_TEST_A", {x:-.25,y:0,z:0});
    create("WF_TEST_B", {x:.25,y:0,z:0});
    create("WF_TEST_C", {x:-.25,y:3,z:0});
    create("WF_TEST_D", {x:.25,y:3,z:0});
    create("WF_TEST_E", {x:-.25,y:4.5,z:0});
    create("WF_TEST_F", {x:.25,y:4.5,z:0});
    create("WF_TEST_REMESH", {x:0,y:1.6,z:0} );
    create("WF_TEST_VOXEL", {x:0,y:-1.6,z:0});
    create("WF_TEST_SDF", {x:1.6,y:0,z:0});
    create("WF_TEST_DECIMATE", {x:-1.6,y:0,z:0});
    create("WF_TEST_QUAD", {x:0,y:0,z:1.6});
    create("WF_TEST_BEVEL", {x:1.6,y:1.6,z:0});
    create("WF_TEST_EXTRUDE", {x:-1.6,y:1.6,z:0});
    create("WF_TEST_INSET", {x:0,y:-1.6,z:0});
    create("WF_TEST_REGION_INSET", {x:0,y:-3.2,z:0});
    const createCustom = (name, p, ix, position) => {
      const mesh = new B.Mesh(name, scene), data = new B.VertexData();
      data.positions = p.slice(); data.indices = ix.slice();
      const normals = []; B.VertexData.ComputeNormals(data.positions, data.indices, normals); data.normals = normals;
      data.applyToMesh(mesh, true); mesh.parent = root; mesh.position.set(position.x, position.y, position.z); mesh.isPickable = true;
      return mesh;
    };
    createCustom("WF_TEST_WELD",
      [0,0,0, 1,0,0, 0,1,0, 0,0,1, 0,0,0],
      [4,2,1, 0,1,3, 0,3,2, 1,2,3],
      {x:-1.6,y:-1.6,z:0});
    createCustom("WF_TEST_FILL",
      [0,0,0, 1,0,0, 1,1,0, 0,1,0, .5,.5,1],
      [0,1,4, 1,2,4, 2,3,4, 3,0,4],
      {x:-1.6,y:-1.6,z:1.6});
    const tetraPositions=[0,0,0, 1,0,0, 0,1,0, 0,0,1],tetraIndices=[0,2,1,0,1,3,0,3,2,1,2,3];
    createCustom("WF_TEST_COMPONENTS",[...tetraPositions,...tetraPositions.map((v,i)=>v+(i%3===0?3:0))],[...tetraIndices,...tetraIndices.map(i=>i+4)],{x:0,y:0,z:0});
    createCustom("WF_TEST_LOOP_CUT",tetraPositions,tetraIndices,{x:0,y:1.6,z:1.6});
    createCustom("WF_TEST_SELECTION",tetraPositions,tetraIndices,{x:0,y:0,z:3.2});
    create("WF_TEST_SPLIT",{x:1.6,y:1.6,z:1.6});
    createCustom("WF_TEST_JOIN_A",tetraPositions,tetraIndices,{x:0,y:0,z:0});
    createCustom("WF_TEST_JOIN_B",tetraPositions.map((v,i)=>v+(i%3===0?2:0)),tetraIndices,{x:0,y:0,z:0});
    const bridgePositions=[],bridgeIndices=[];
    const addOpenTube=(n,z0,z1,outerZ,outerBottom)=>{const base=bridgePositions.length/3;for(const z of [z0,z1])for(let i=0;i<n;i++){const angle=2*Math.PI*i/n;bridgePositions.push(Math.cos(angle)*.35,Math.sin(angle)*.35,z);}for(let i=0;i<n;i++){const a=base+i,b=base+(i+1)%n,c=base+n+(i+1)%n,d=base+n+i;bridgeIndices.push(a,b,c,a,c,d);}const center=bridgePositions.length/3;bridgePositions.push(0,0,outerZ);const ring=outerBottom?base:base+n;for(let i=0;i<n;i++){const a=ring+i,b=ring+(i+1)%n;if(outerBottom)bridgeIndices.push(center,b,a);else bridgeIndices.push(center,a,b);}};
    addOpenTube(8,-.8,0,-.8,true);addOpenTube(6,1,1.8,1.8,false);
    const bridgeMesh=new B.Mesh("WF_TEST_BRIDGE",scene),bridgeData=new B.VertexData();bridgeData.positions=bridgePositions;bridgeData.indices=bridgeIndices;const bridgeNormals=[];B.VertexData.ComputeNormals(bridgeData.positions,bridgeData.indices,bridgeNormals);bridgeData.normals=bridgeNormals;bridgeData.applyToMesh(bridgeMesh,true);bridgeMesh.parent=root;bridgeMesh.position.set(1.6,-1.6,0);bridgeMesh.isPickable=true;
    const exported = await B.GLTF2Export.GLBAsync(scene, "worldforge-geometry-fixture", {
      shouldExportNode: node => node === root || node.parent === root
    });
    const entry = Object.entries(exported.glTFFiles || {}).find(([name]) => name.toLowerCase().endsWith(".glb"));
    if (!entry) throw new Error("Could not export isolated geometry fixture.");
    const bytes = new Uint8Array(await entry[1].arrayBuffer());
    let binary = ""; for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i,i+0x8000));
    return { base64: btoa(binary), bytes: bytes.length };
  });
  const imported = await page.evaluate(async base64 => {
    return await window.worldForgeCommandCenter.execute({ op: "PROJECT.IMPORT_GLB", base64, name: "WorldForge Geometry Test Fixture", metadata: { modelId: "worldforge-geometry-test-fixture" } });
  }, fixture.base64);
  const active = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel);
  if (active?.id !== "worldforge-geometry-test-fixture") throw new Error("Isolated geometry fixture did not become the active model.");
  const names = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspect().meshes.map(mesh => mesh.name));
  for (const required of ["WF_TEST_A","WF_TEST_B","WF_TEST_C","WF_TEST_D","WF_TEST_E","WF_TEST_F","WF_TEST_REMESH","WF_TEST_VOXEL","WF_TEST_SDF","WF_TEST_DECIMATE","WF_TEST_QUAD","WF_TEST_BEVEL","WF_TEST_EXTRUDE","WF_TEST_INSET","WF_TEST_BRIDGE","WF_TEST_WELD","WF_TEST_FILL","WF_TEST_COMPONENTS","WF_TEST_LOOP_CUT","WF_TEST_SELECTION","WF_TEST_SPLIT","WF_TEST_JOIN_A","WF_TEST_JOIN_B"]) if (!names.includes(required)) throw new Error("Fixture mesh missing after GLB round-trip: " + required);

  const knifeGateBefore = await page.evaluate(() => ({
    history: window.worldForgeCommandCenter?.history?.()?.length ?? 0,
    modelId: window.__WORLDFORGE_WORKSPACE__?.activeModel?.id ?? null,
    meshCount: window.__WORLDFORGE_WORKSPACE__?.inspect?.()?.meshes?.length ?? 0
  }));
  await page.locator("#drawerHeader").click();
  await page.locator("#productionAgentPrompt").fill("Создай охотничий нож");
  await page.locator("#runProductionAgent").click();
  await page.waitForFunction(() => window.__WORLDFORGE_PRODUCTION_AGENT__?.plan?.route === "reference-driven-command-reconstruction" && window.__WORLDFORGE_PRODUCTION_AGENT__?.status === "needs_input", null, { timeout: 30000 });
  const knifeGateAfter = await page.evaluate(() => ({
    status: window.__WORLDFORGE_PRODUCTION_AGENT__?.status,
    route: window.__WORLDFORGE_PRODUCTION_AGENT__?.plan?.route,
    geometryGenerated: window.__WORLDFORGE_PRODUCTION_AGENT__?.geometryGenerated,
    question: window.__WORLDFORGE_PRODUCTION_AGENT__?.plan?.question,
    history: window.worldForgeCommandCenter?.history?.()?.length ?? 0,
    modelId: window.__WORLDFORGE_WORKSPACE__?.activeModel?.id ?? null,
    meshCount: window.__WORLDFORGE_WORKSPACE__?.inspect?.()?.meshes?.length ?? 0
  }));
  if (knifeGateAfter.status !== "needs_input" || knifeGateAfter.route !== "reference-driven-command-reconstruction" ||
      knifeGateAfter.geometryGenerated !== false || knifeGateAfter.history !== knifeGateBefore.history ||
      knifeGateAfter.modelId !== knifeGateBefore.modelId || knifeGateAfter.meshCount !== knifeGateBefore.meshCount) {
    throw new Error("Hunting-knife authoring gate mutated the fixture or failed to request references: " + JSON.stringify({before:knifeGateBefore,after:knifeGateAfter}));
  }
  await writeFile(path.join(artifact, "hunting-knife-command-plan-gate.json"), JSON.stringify({schema:"worldforge.knife-plan-fixture/v1",fixtureModelId:knifeGateAfter.modelId,...knifeGateAfter,commandHistoryDelta:knifeGateAfter.history-knifeGateBefore.history,geometryMutation:false}, null, 2) + "\n");
  console.log("Reference-driven hunting knife command gate PASS:", JSON.stringify(knifeGateAfter));
  await page.locator("#productionAgentPrompt").fill("");

  await page.evaluate(() => { const panel=document.getElementById("modelMaterialPanel"); if(panel)panel.open=true; document.getElementById("createModelMaterial")?.click(); });
  await page.waitForFunction(() => /Можно рисовать|Материал не создан/.test(document.getElementById("modelMaterialStatus")?.textContent || ""), null, { timeout: 60000 });
  const materialStatus = await page.locator("#modelMaterialStatus").innerText();
  if (materialStatus.includes("Материал не создан")) throw new Error("Fixture PBR material setup failed: " + materialStatus);

  const execute = async command => {
    const result = await page.evaluate(async value => window.worldForgeCommandCenter.execute(value), command);
    if (!result || result.ok === false) throw new Error(command.op + " returned a failed result: " + JSON.stringify(result));
    return result;
  };
  const selectionTargets = await page.evaluate(() => {
    const B=window.BABYLON,scene=window.__WORLDFORGE_REFERENCE__.scene,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,camera=window.__WORLDFORGE_REFERENCE__.camera,mesh=root.getChildMeshes(false).find(item=>item.name==="WF_TEST_SELECTION"),canvas=document.getElementById("view"),rect=canvas.getBoundingClientRect(),engine=scene.getEngine();
    if(!mesh)throw new Error("Component selection fixture mesh is unavailable.");
    mesh.computeWorldMatrix(true);
    const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),indices=mesh.getIndices(),viewport=camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight());
    const project=id=>{const o=id*3,local=new B.Vector3(positions[o],positions[o+1],positions[o+2]),world=B.Vector3.TransformCoordinates(local,mesh.getWorldMatrix()),p=B.Vector3.Project(world,B.Matrix.Identity(),scene.getTransformMatrix(),viewport);return {x:rect.left+p.x*rect.width/engine.getRenderWidth(),y:rect.top+p.y*rect.height/engine.getRenderHeight()};};
    return Array.from({length:indices.length/3},(_,face)=>{const ids=[indices[face*3],indices[face*3+1],indices[face*3+2]],p=ids.map(project);return {face,center:{x:(p[0].x+p[1].x+p[2].x)/3,y:(p[0].y+p[1].y+p[2].y)/3},vertices:p,edges:p.map((a,i)=>({x:(a.x+p[(i+1)%3].x)/2,y:(a.y+p[(i+1)%3].y)/2}))};});
  });
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  let componentPick=null;
  await page.locator('[data-component-mode="vertex"]').click();
  for(const face of selectionTargets){for(const point of face.vertices){await page.mouse.click(point.x,point.y);componentPick=await page.evaluate(()=>window.worldForgeComponentSelectionApi?.selection||null);if(componentPick?.mode==="vertex"&&componentPick.meshName==="WF_TEST_SELECTION")break;}if(componentPick?.mode==="vertex"&&componentPick.meshName==="WF_TEST_SELECTION")break;}
  if(componentPick?.mode!=="vertex"||componentPick.indices.length!==1)throw new Error("Vertex viewport selection failed: "+JSON.stringify(componentPick));
  const sourceVertexSnapshot=await page.evaluate(()=>{const B=window.BABYLON,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,mesh=root.getChildMeshes(false).find(item=>item.name==="WF_TEST_SELECTION");if(!mesh)throw new Error("Active project source mesh is unavailable.");return {positions:Array.from(mesh.getVerticesData(B.VertexBuffer.PositionKind)),uvs:Array.from(mesh.getVerticesData(B.VertexBuffer.UVKind)||[]),colors:Array.from(mesh.getVerticesData(B.VertexBuffer.ColorKind)||[])};});
  const selectedVertexCommand=await page.evaluate(()=>window.worldForgeComponentSelectionApi.buildCommand({op:"GEOMETRY.COMPONENT_TRANSFORM",mode:"translate",vector:{x:.025,y:0,z:0},maxTriangles:50000}));
  if(selectedVertexCommand.op!=="GEOMETRY.COMPONENT_TRANSFORM"||selectedVertexCommand.vertexIndices.length!==1)throw new Error("Vertex selection-to-command bridge failed: "+JSON.stringify(selectedVertexCommand));
  await page.locator("#componentTransformX").fill("0.025");
  await page.locator("#componentMoveButton").click();
  try{await page.waitForFunction(()=>/MOVE выполнен|MOVE:/.test(document.getElementById("componentSelectionStatus")?.textContent||""),null,{timeout:15000});}
  catch(error){const diagnostic=await page.evaluate(()=>({status:document.getElementById("componentSelectionStatus")?.textContent||"",selection:window.worldForgeComponentSelectionApi?.selection,mode:window.worldForgeComponentSelectionApi?.mode,lastResult:window.worldForgeLastComponentTransformResult,button:document.getElementById("componentMoveButton")?.outerHTML,toolbarMode:document.getElementById("componentSelectionToolbar")?.dataset.mode}));throw new Error(error.message+"; Vertex Move UI diagnostics="+JSON.stringify(diagnostic));}
  const vertexTransformStatus=await page.locator("#componentSelectionStatus").innerText();
  if(!vertexTransformStatus.includes("MOVE выполнен"))throw new Error("Selected Vertex Move button failed: "+vertexTransformStatus);
  const componentTransform=await page.evaluate(()=>window.worldForgeLastComponentTransformResult);
  if(componentTransform.selectedVertices!==1||!componentTransform.sourcesPreserved||componentTransform.sourceHidden!==true)throw new Error("Selected component transform command failed: "+JSON.stringify(componentTransform));
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable after component transform."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  const sourceAfterTransform=await page.evaluate(resultName=>{const B=window.BABYLON,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,meshes=root.getChildMeshes(false),source=meshes.find(item=>item.name==="WF_TEST_SELECTION"),result=meshes.find(item=>item.name===resultName);if(!source||!result)throw new Error("Active project transform source/result mesh is unavailable.");return {visible:source.isVisible,positions:Array.from(source.getVerticesData(B.VertexBuffer.PositionKind)),uvs:Array.from(source.getVerticesData(B.VertexBuffer.UVKind)||[]),colors:Array.from(source.getVerticesData(B.VertexBuffer.ColorKind)||[]),resultUvs:Array.from(result.getVerticesData(B.VertexBuffer.UVKind)||[]),resultColors:Array.from(result.getVerticesData(B.VertexBuffer.ColorKind)||[])};},componentTransform.resultMesh);
  if(sourceAfterTransform.visible!==false||JSON.stringify(sourceAfterTransform.positions)!==JSON.stringify(sourceVertexSnapshot.positions)||JSON.stringify(sourceAfterTransform.uvs)!==JSON.stringify(sourceVertexSnapshot.uvs)||JSON.stringify(sourceAfterTransform.colors)!==JSON.stringify(sourceVertexSnapshot.colors))throw new Error("Component transform mutated or failed to hide its preserved source mesh: "+JSON.stringify({componentTransform,sourceVertexSnapshot,sourceAfterTransform}));
  if(componentTransform.uvPreserved!==(sourceVertexSnapshot.uvs.length>0)||componentTransform.colorsPreserved!==(sourceVertexSnapshot.colors.length>0)||JSON.stringify(sourceAfterTransform.resultUvs)!==JSON.stringify(sourceVertexSnapshot.uvs)||JSON.stringify(sourceAfterTransform.resultColors)!==JSON.stringify(sourceVertexSnapshot.colors))throw new Error("Component transform failed to preserve existing UV0 or vertex color buffers.");
  const transformedTargets=await page.evaluate(meshName=>{
    const B=window.BABYLON,scene=window.__WORLDFORGE_REFERENCE__.scene,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,camera=window.__WORLDFORGE_REFERENCE__.camera,mesh=root.getChildMeshes(false).find(item=>item.name===meshName),canvas=document.getElementById("view"),rect=canvas.getBoundingClientRect(),engine=scene.getEngine();
    if(!mesh||mesh.isVisible===false)throw new Error("Transformed component result is not visible.");
    mesh.computeWorldMatrix(true);const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),indices=mesh.getIndices(),viewport=camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight());
    const project=id=>{const o=id*3,local=new B.Vector3(positions[o],positions[o+1],positions[o+2]),world=B.Vector3.TransformCoordinates(local,mesh.getWorldMatrix()),p=B.Vector3.Project(world,B.Matrix.Identity(),scene.getTransformMatrix(),viewport);return {x:rect.left+p.x*rect.width/engine.getRenderWidth(),y:rect.top+p.y*rect.height/engine.getRenderHeight()};};
    return Array.from({length:indices.length/3},(_,face)=>{const ids=[indices[face*3],indices[face*3+1],indices[face*3+2]],p=ids.map(project);return {face,center:{x:(p[0].x+p[1].x+p[2].x)/3,y:(p[0].y+p[1].y+p[2].y)/3},vertices:p,edges:p.map((a,i)=>({x:(a.x+p[(i+1)%3].x)/2,y:(a.y+p[(i+1)%3].y)/2}))};});
  },componentTransform.resultMesh);
  await page.locator('[data-component-mode="edge"]').click();componentPick=null;
  for(const face of transformedTargets){for(const point of face.edges){await page.mouse.click(point.x,point.y);componentPick=await page.evaluate(()=>window.worldForgeComponentSelectionApi?.selection||null);if(componentPick?.mode==="edge"&&componentPick.meshName===componentTransform.resultMesh)break;}if(componentPick?.mode==="edge"&&componentPick.meshName===componentTransform.resultMesh)break;}
  if(componentPick?.mode!=="edge"||componentPick.indices.length!==1)throw new Error("Edge viewport selection failed: "+JSON.stringify(componentPick));
  await page.locator("#componentBevelButton").click();
  await page.waitForFunction(()=>/BEVEL добавлен|BEVEL:/.test(document.getElementById("componentSelectionStatus")?.textContent||""),null,{timeout:15000});
  const bevelStatus=await page.locator("#componentSelectionStatus").innerText();
  if(!bevelStatus.includes("BEVEL добавлен"))throw new Error("Selected Bevel button failed: "+bevelStatus);
  const componentEdgeBevel=await page.evaluate(()=>window.worldForgeLastEdgeOperationResult);
  if(!componentEdgeBevel?.ok||!componentEdgeBevel.live||componentEdgeBevel.type!=="rounding"||componentEdgeBevel.modifiers<1)throw new Error("Selected Bevel operation failed: "+JSON.stringify(componentEdgeBevel));
  const discardedBevel=await execute({op:"GEOMETRY.STACK.DISCARD"});
  if(!discardedBevel?.ok||!discardedBevel.discarded)throw new Error("Disposable Bevel stack did not discard cleanly: "+JSON.stringify(discardedBevel));
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable before Edge Slide."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  const selectedEdgeSlideCommand=await page.evaluate(()=>window.worldForgeComponentSelectionApi.buildCommand({op:"GEOMETRY.LOOP_CUT",slide:.1,maxTriangles:50000}));
  await page.locator("#componentSlideButton").click();
  try{await page.waitForFunction(()=>/EDGE SLIDE выполнен|EDGE SLIDE:/.test(document.getElementById("componentSelectionStatus")?.textContent||""),null,{timeout:15000});}
  catch(error){const diagnostic=await page.evaluate(()=>({status:document.getElementById("componentSelectionStatus")?.textContent||"",selection:window.worldForgeComponentSelectionApi?.selection,lastResult:window.worldForgeLastEdgeOperationResult}));throw new Error(error.message+"; Edge Slide UI diagnostics="+JSON.stringify({selectedEdgeSlideCommand,diagnostic}));}
  const edgeSlideStatus=await page.locator("#componentSelectionStatus").innerText();
  if(!edgeSlideStatus.includes("EDGE SLIDE выполнен"))throw new Error("Selected Edge Slide button failed: "+edgeSlideStatus);
  const edgeSlide=await page.evaluate(()=>window.worldForgeLastEdgeOperationResult);
  if(!edgeSlide?.resultMesh||!edgeSlide.sourcesPreserved||edgeSlide.cutEdgeCount<1)throw new Error("Selected Edge Slide operation failed: "+JSON.stringify(edgeSlide));
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable before face Inset."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  const slideTargets=await page.evaluate(meshName=>{
    const B=window.BABYLON,scene=window.__WORLDFORGE_REFERENCE__.scene,root=window.__WORLDFORGE_REFERENCE__.activeModelRoot,camera=window.__WORLDFORGE_REFERENCE__.camera,mesh=root.getChildMeshes(false).find(item=>item.name===meshName),canvas=document.getElementById("view"),rect=canvas.getBoundingClientRect(),engine=scene.getEngine();
    if(!mesh||mesh.isVisible===false)throw new Error("Edge Slide result mesh is not visible.");
    mesh.computeWorldMatrix(true);const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),indices=mesh.getIndices(),viewport=camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight());
    const project=id=>{const o=id*3,local=new B.Vector3(positions[o],positions[o+1],positions[o+2]),world=B.Vector3.TransformCoordinates(local,mesh.getWorldMatrix()),p=B.Vector3.Project(world,B.Matrix.Identity(),scene.getTransformMatrix(),viewport);return {x:rect.left+p.x*rect.width/engine.getRenderWidth(),y:rect.top+p.y*rect.height/engine.getRenderHeight()};};
    return Array.from({length:indices.length/3},(_,face)=>{const ids=[indices[face*3],indices[face*3+1],indices[face*3+2]],p=ids.map(project);return {face,center:{x:(p[0].x+p[1].x+p[2].x)/3,y:(p[0].y+p[1].y+p[2].y)/3},vertices:p,edges:p.map((a,i)=>({x:(a.x+p[(i+1)%3].x)/2,y:(a.y+p[(i+1)%3].y)/2}))};});
  },edgeSlide.resultMesh);
  await page.locator('[data-component-mode="face"]').click();componentPick=null;
  for(const face of slideTargets){await page.mouse.click(face.center.x,face.center.y);componentPick=await page.evaluate(()=>window.worldForgeComponentSelectionApi?.selection||null);if(componentPick?.mode==="face"&&componentPick.meshName===edgeSlide.resultMesh)break;}
  if(componentPick?.mode!=="face"||componentPick.indices.length!==1)throw new Error("Face viewport selection failed: "+JSON.stringify(componentPick));
  const selectedFaceCommand=await page.evaluate(()=>window.worldForgeComponentSelectionApi.buildCommand({op:"GEOMETRY.INSET",width:.04,mode:"individual"}));
  if(selectedFaceCommand.op!=="GEOMETRY.INSET"||selectedFaceCommand.target!==edgeSlide.resultMesh||selectedFaceCommand.faceIndices.length!==1)throw new Error("Selection-to-typed-command bridge failed: "+JSON.stringify(selectedFaceCommand));
  await page.locator("#componentInsetButton").click();
  await page.waitForFunction(()=>/INSET выполнен|INSET:/.test(document.getElementById("componentSelectionStatus")?.textContent||""),null,{timeout:15000});
  const selectedInsetStatus=await page.locator("#componentSelectionStatus").innerText();
  if(!selectedInsetStatus.includes("INSET выполнен"))throw new Error("Selected face Inset button failed: "+selectedInsetStatus);
  console.log("Viewport component selection PASS:",JSON.stringify({vertex:"selected",transform:componentTransform.mode,transformResult:componentTransform.resultMesh,edge:"selected",bevel:componentEdgeBevel.type,edgeSlide:edgeSlide.resultMesh,face:componentPick.indices,typedCommand:selectedFaceCommand.op,operationStatus:await page.locator("#componentSelectionStatus").innerText()}));
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  const created = await execute({ op:"GEOMETRY.CREATE_MESH", name:"WF_TEST_TYPED_CREATE", positions:[0,0,0, .4,0,0, 0,.3,0], indices:[0,1,2], uvs:[0,0,1,0,0,1], colors:[.2,.8,.1,1, 1,.4,.05,1, .2,.8,.1,1], material:{color:"#d4d7dc",roughness:.5,metallic:.3}, position:{x:0,y:.6,z:0} });
  if (created.vertices !== 3 || created.triangles !== 1 || !created.uv0 || !created.vertexColors || created.createdThrough !== "typed-command-center") throw new Error("Typed mesh creation fixture failed: " + JSON.stringify(created));
  await execute({op:"GEOMETRY.DELETE",target:"WF_TEST_TYPED_CREATE"});


  const mirrorSource = await execute({op:"GEOMETRY.CREATE_MESH",name:"WF_TEST_MIRROR_HALF",positions:[0,0,0,0,1,0,0,0,1,.5,.5,.5],indices:[0,1,3,1,2,3,2,0,3],material:{color:"#8d9aa8",roughness:.45,metallic:.5},position:{x:1.5,y:.6,z:0}});
  if(mirrorSource.vertices!==4||mirrorSource.triangles!==3) throw new Error("Mirror source fixture creation failed: "+JSON.stringify(mirrorSource));
  const mirror = await execute({op:"GEOMETRY.MIRROR_APPLY",target:"WF_TEST_MIRROR_HALF",axis:"x",offset:0,tolerance:.00001,maxTriangles:80000,name:"WF_TEST_MIRROR_FULL"});
  if(mirror.vertices!==5||mirror.triangles!==6||mirror.seamVertices!==3||!mirror.sourcePreservedHidden) throw new Error("Applied mirror fixture failed seam/topology checks: "+JSON.stringify(mirror));
  const weld = await execute({ op:"GEOMETRY.WELD", target:"WF_TEST_WELD", tolerance:.0001, preserveUVSeams:true, preserveMaterialSeams:true, maxTriangles:50000 });
  if (weld.weldedVertices !== 1 || !weld.topology?.isClosedManifold) throw new Error("Weld fixture failed vertex/topology checks: " + JSON.stringify(weld));
  const fillHoles = await execute({ op:"GEOMETRY.FILL_HOLES", target:"WF_TEST_FILL", boundaryLoop:[0,1,2,3], planarityTolerance:.001, maxTriangles:50000 });
  if (!fillHoles.topology?.isClosedManifold || fillHoles.addedTriangles !== 2 || fillHoles.remainingBoundaryLoops !== 0) throw new Error("Fill Holes fixture failed cap/manifold checks: " + JSON.stringify(fillHoles));
  const separate = await execute({ op:"GEOMETRY.SEPARATE", target:"WF_TEST_COMPONENTS", maxComponents:16, maxTriangles:50000 });
  if (separate.componentCount !== 2 || separate.results.length !== 2) throw new Error("Separate fixture failed loose-component extraction: " + JSON.stringify(separate));
  const split = await execute({ op:"GEOMETRY.SPLIT", target:"WF_TEST_SPLIT", faceIndices:[0], maxTriangles:50000 });
  if (split.selectedFaces !== 1 || split.remainingFaces !== 11) throw new Error("Split fixture failed selected-face extraction: " + JSON.stringify(split));
  const join = await execute({ op:"GEOMETRY.JOIN", targets:["WF_TEST_JOIN_A","WF_TEST_JOIN_B"], maxTriangles:50000 });
  if (join.sourceMeshCount !== 2 || join.triangles !== 8 || !join.sourcesPreserved) throw new Error("Join fixture failed mesh merge: " + JSON.stringify(join));
  const booleanUnion = await execute({ op:"GEOMETRY.BOOLEAN", target:"WF_TEST_A", tool:"WF_TEST_B", operation:"union" });
  if (!booleanUnion.topology?.isClosedManifold || booleanUnion.triangles < 1 || !booleanUnion.sourcesPreserved) throw new Error("Boolean UNION fixture failed manifold/source checks: " + JSON.stringify(booleanUnion));
  const booleanDifference = await execute({ op:"GEOMETRY.BOOLEAN", target:"WF_TEST_C", tool:"WF_TEST_D", operation:"subtract" });
  if (!booleanDifference.topology?.isClosedManifold || booleanDifference.triangles < 1 || !booleanDifference.sourcesPreserved) throw new Error("Boolean DIFFERENCE fixture failed manifold/source checks: " + JSON.stringify(booleanDifference));
  const booleanIntersection = await execute({ op:"GEOMETRY.BOOLEAN", target:"WF_TEST_E", tool:"WF_TEST_F", operation:"intersect" });
  if (!booleanIntersection.topology?.isClosedManifold || booleanIntersection.triangles < 1 || !booleanIntersection.sourcesPreserved) throw new Error("Boolean INTERSECTION fixture failed manifold/source checks: " + JSON.stringify(booleanIntersection));
  const remesh = await execute({ op:"GEOMETRY.REMESH", target:"WF_TEST_REMESH", targetEdgeLength:.45, iterations:3, smoothing:.08 });
  if (!(remesh.triangles > 12 && remesh.vertices > 8)) throw new Error("Remesh did not rebuild the fixture tessellation: " + JSON.stringify(remesh));
  const voxel = await execute({ op:"GEOMETRY.VOXEL_REMESH", target:"WF_TEST_VOXEL", voxelSize:.2, maxVoxels:10000, maxTriangles:50000 });
  if (!voxel.topology?.isClosedManifold || voxel.triangles <= 12 || !voxel.occupiedVoxels) throw new Error("Voxel Remesh fixture failed topology/occupancy checks: " + JSON.stringify(voxel));
  const sdf = await execute({ op:"GEOMETRY.SDF_REMESH", target:"WF_TEST_SDF", cellSize:.2, bandWidth:4, maxSamples:5000, maxTriangles:50000, maxDistanceTests:100000, maxRayTests:100000 });
  if (!sdf.topology?.isClosedManifold || sdf.triangles <= 12 || !sdf.distanceTests || !sdf.samples) throw new Error("SDF Remesh fixture failed topology/distance-field checks: " + JSON.stringify(sdf));
  const decimate = await execute({ op:"GEOMETRY.DECIMATE", target:"WF_TEST_DECIMATE", targetRatio:.5, maxTriangles:50000, preserveBoundaries:true, preserveUVSeams:true, preserveMaterialSeams:true, preserveSharpEdges:false });
  if (decimate.triangles >= decimate.sourceTriangles || !decimate.collapses || !decimate.topology?.isClosedManifold) throw new Error("Decimate fixture failed reduction/topology checks: " + JSON.stringify(decimate));
  const quad = await execute({ op:"GEOMETRY.QUAD_REMESH", target:"WF_TEST_QUAD", cellSize:.2, bandWidth:4, maxSamples:5000, maxQuads:10000, maxDistanceTests:100000, maxRayTests:100000, preserveSharpFeatures:true, featureAngleDeg:45 });
  if (!quad.topology?.isClosedManifold || !quad.quads || quad.triangles !== quad.quads*2 || quad.quadRatio < .99) throw new Error("Quad Remesh fixture failed quad/manifold checks: " + JSON.stringify(quad));
  await page.evaluate(() => { const autopilot=window.__WORLDFORGE_MFG_AUTOPILOT__; if(!autopilot) throw new Error("Fixture autopilot state is unavailable."); autopilot.currentStage="blockout"; autopilot.currentStageLabel="Blockout"; });
  const bevelSetup=await page.evaluate(()=>{
    const ref=window.__WORLDFORGE_REFERENCE__,mesh=ref.activeModelRoot.getChildMeshes(false).find(item=>item.name==="WF_TEST_BEVEL"),B=window.BABYLON;
    if(!mesh)throw new Error("Bevel fixture source mesh is missing.");
    const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),indices=mesh.getIndices(),uvs=[];
    for(let i=0;i<positions.length;i+=3)uvs.push(positions[i],positions[i+1]);
    mesh.setVerticesData(B.VertexBuffer.UVKind,uvs,true);
    const multi=new B.MultiMaterial("WF_TEST_BEVEL_MULTI",ref.scene);
    multi.subMaterials=[new B.StandardMaterial("WF_BEVEL_MAT_0",ref.scene),new B.StandardMaterial("WF_BEVEL_MAT_1",ref.scene),new B.StandardMaterial("WF_BEVEL_MAT_CAP",ref.scene)];
    mesh.material=multi;mesh.subMeshes=[];
    const split=Math.floor(indices.length/6)*3;
    new B.SubMesh(0,0,mesh.getTotalVertices(),0,split,mesh);
    new B.SubMesh(1,0,mesh.getTotalVertices(),split,indices.length-split,mesh);
    return {uvCount:uvs.length,triangles:indices.length/3,sourceMaterials:mesh.subMeshes.map(item=>item.materialIndex)};
  });
  const bevel = await execute({ op:"GEOMETRY.BEVEL", target:"WF_TEST_BEVEL", width:.02, segments:3, profile:.5, clampOverlap:true, angleThresholdDeg:1,bevelMaterialIndex:2 });
  if (!bevel.ok || !bevel.live || bevel.triangles <= 12) throw new Error("Bevel fixture failed geometry/segment checks: " + JSON.stringify(bevel));
  const bevelAttributes=await page.evaluate(()=>{
    const preview=window.__WORLDFORGE_REFERENCE__.scene.getMeshByName("WF_TEST_BEVEL · LIVE MODIFIERS");
    if(!preview)throw new Error("Bevel preview mesh is missing.");
    const uv=preview.getVerticesData(window.BABYLON.VertexBuffer.UVKind),position=preview.getVerticesData(window.BABYLON.VertexBuffer.PositionKind);
    return {uvCount:uv?.length||0,vertexCount:(position?.length||0)/3,materialSlots:preview.material?.subMaterials?.length||0,subMeshMaterials:preview.subMeshes.map(item=>item.materialIndex)};
  });
  if(bevelAttributes.uvCount!==bevelAttributes.vertexCount*2||!bevelAttributes.subMeshMaterials.includes(2)||!bevelAttributes.subMeshMaterials.includes(0)||!bevelAttributes.subMeshMaterials.includes(1))throw new Error("Bevel did not preserve UV0 and material submeshes: "+JSON.stringify({bevelSetup,bevelAttributes}));
  const extrude = await execute({ op:"GEOMETRY.EXTRUDE", target:"WF_TEST_EXTRUDE", faceIndices:[0], distance:.15, maxTriangles:50000 });
  if (!extrude.topology?.isClosedManifold || extrude.boundaryEdges !== 3 || extrude.triangles <= 12) throw new Error("Extrude fixture failed manifold/cap checks: " + JSON.stringify(extrude));
  const inset = await execute({ op:"GEOMETRY.INSET", target:"WF_TEST_INSET", faceIndices:[0,1], width:.05, clampOverlap:true, maxTriangles:50000 });
  const regionInset = await execute({ op:"GEOMETRY.INSET", target:"WF_TEST_REGION_INSET", faceIndices:[0,1], mode:"region", width:.05, clampOverlap:true, maxTriangles:50000 });
  if (!regionInset.topology?.isClosedManifold || regionInset.triangles !== 20 || regionInset.selectedFaces !== 2 || regionInset.operation !== "connected-region-inset" || regionInset.boundaryEdges !== 4 || regionInset.regionVertices !== 4 || regionInset.capTriangles !== 2) throw new Error("Connected Region Inset fixture failed boundary/cap/manifold checks: " + JSON.stringify(regionInset));
  if (!inset.topology?.isClosedManifold || inset.triangles <= 12 || inset.selectedFaces !== 2 || inset.operation !== "individual-faces-inset") throw new Error("Multi-face Inset fixture failed manifold/selection/offset checks: " + JSON.stringify(inset));
  const bridge = await execute({ op:"GEOMETRY.BRIDGE_LOOPS", target:"WF_TEST_BRIDGE", segments:2, twist:1, maxTriangles:50000, maxVertices:50000 });
  if (!bridge.topology?.isClosedManifold || bridge.sourceBoundaryLoops !== 2 || bridge.resultBoundaryLoops !== 0 || bridge.quads !== 16) throw new Error("Bridge Loops fixture failed resample/manifold checks: " + JSON.stringify(bridge));
  const loopSeed = await page.evaluate(() => { const mesh=window.__WORLDFORGE_REFERENCE__.scene.getMeshByName("WF_TEST_LOOP_CUT"); const ix=mesh?.getIndices(); if(!ix||ix.length<2)throw new Error("Loop Cut fixture seed edge is unavailable."); return [ix[0],ix[1]]; });
  const loopCut = await execute({ op:"GEOMETRY.LOOP_CUT", target:"WF_TEST_LOOP_CUT", seedEdge:loopSeed, slide:.1, maxTriangles:50000 });
  if (!loopCut.automaticLoop || !loopCut.sourcesPreserved || !loopCut.topology?.isClosedManifold || loopCut.cutEdgeCount<3 || loopCut.triangles<=4) throw new Error("Automatic Loop Cut fixture failed traversal/manifold/source checks: " + JSON.stringify(loopCut));
  const texture = await execute({ op:"MATERIAL.TEXTURE", uv:{x:.5,y:.5}, channel:"albedo", color:"#d09030", radius:18, opacity:.9, softness:.6 });
  if (texture.channel !== "albedo" || !texture.result) throw new Error("Texture paint did not return a paint result.");
  const sceneBefore = await execute({op:"SCENE.INSPECT"});
  if(sceneBefore.document.modelId!==active.id||sceneBefore.counts.objectCount!==0)throw new Error("Scene document did not initialize for the disposable project: "+JSON.stringify(sceneBefore));
  await execute({op:"SCENE.TRANSACTION.BEGIN",transactionId:"fixture-scene-tx",label:"Create test assembly"});
  await execute({op:"SCENE.OBJECT.CREATE",objectId:"fixture-assembly",name:"Fixture Assembly"});
  await execute({op:"SCENE.OBJECT.CREATE",objectId:"fixture-mesh-object",name:"Fixture Mesh",parentId:"fixture-assembly"});
  await execute({op:"SCENE.COMPONENT.ATTACH",componentId:"fixture-mesh-component",objectId:"fixture-mesh-object",type:"mesh",meshName:"WF_TEST_BEVEL"});
  const sceneCommitted = await execute({op:"SCENE.TRANSACTION.COMMIT",transactionId:"fixture-scene-tx"});
  if(sceneCommitted.document.objects.length!==2||sceneCommitted.document.components.length!==1||sceneCommitted.history.undo.length!==1)throw new Error("Scene transaction did not commit as one atomic undo step: "+JSON.stringify(sceneCommitted));
  const parentBeforeSave=await page.evaluate(()=>window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).filter(mesh=>mesh.name==="WF_TEST_BEVEL").map(mesh=>mesh.parent?.name));
  if(parentBeforeSave.length!==1||parentBeforeSave[0]!=="WF_SCENE_OBJECT:fixture-mesh-object")throw new Error("Initial scene component parenting failed before persistence: "+JSON.stringify(parentBeforeSave));
  const sceneSaved=await page.evaluate(()=>{const state=window.__WORLDFORGE_REFERENCE__.activeModelRoot?.metadata?.worldForgeScene;if(!state?.document||!state?.history)throw new Error("Committed scene document/history were not persisted in active project metadata.");return {sceneDocument:state.document,sceneHistory:state.history};});
  if(sceneSaved.sceneDocument.objects.length!==2||sceneSaved.sceneHistory.undo.length!==1)throw new Error("Committed scene metadata is incomplete: "+JSON.stringify(sceneSaved));
  const sceneReload=await execute({op:"PROJECT.IMPORT_GLB",base64:fixture.base64,name:"WorldForge Scene Persistence Fixture",metadata:{modelId:active.id,...sceneSaved}});
  if(!sceneReload?.ok||sceneReload.modelId!==active.id)throw new Error("PROJECT.IMPORT_GLB did not restore scene identity: "+JSON.stringify(sceneReload));
  const sceneRestored=await execute({op:"SCENE.INSPECT"});
  if(sceneRestored.document.objects.length!==2||sceneRestored.document.components.length!==1||sceneRestored.history.undo.length!==1)throw new Error("Scene document or undo history did not survive GLB/project metadata round-trip: "+JSON.stringify(sceneRestored));
  const parentAfterReload=await page.evaluate(()=>window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).filter(mesh=>mesh.name==="WF_TEST_BEVEL").map(mesh=>mesh.parent?.name));
  if(parentAfterReload.length!==1||parentAfterReload[0]!=="WF_SCENE_OBJECT:fixture-mesh-object")throw new Error("Scene component parenting failed after project reload: "+JSON.stringify(parentAfterReload));
  const persistedUndo=await execute({op:"SCENE.UNDO"});
  const persistedRedo=await execute({op:"SCENE.REDO"});
  if(!persistedUndo.changed||persistedUndo.document.objects.length!==0||!persistedRedo.changed||persistedRedo.document.objects.length!==2)throw new Error("Persisted scene Undo/Redo failed after reload.");
  const attachedParents = await page.evaluate(()=>{const root=window.__WORLDFORGE_REFERENCE__.activeModelRoot;return root.getChildMeshes(false).filter(mesh=>mesh.name==="WF_TEST_BEVEL").map(mesh=>({parent:mesh.parent?.name,uniqueId:mesh.uniqueId,root:root.name}));});
  if(attachedParents.length!==1||attachedParents[0].parent!=="WF_SCENE_OBJECT:fixture-mesh-object")throw new Error("Scene component did not attach to its object node: "+JSON.stringify(attachedParents));
  const baselineX=await page.evaluate(()=>{const mesh=window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).find(mesh=>mesh.name==="WF_TEST_BEVEL");mesh.computeWorldMatrix(true);return mesh.getAbsolutePosition().x;});
  await execute({op:"SCENE.OBJECT.TRANSFORM",objectId:"fixture-assembly",transform:{position:{x:1,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}});
  const movedX=await page.evaluate(()=>{const mesh=window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).find(mesh=>mesh.name==="WF_TEST_BEVEL");mesh.computeWorldMatrix(true);return mesh.getAbsolutePosition().x;});
  if(movedX<baselineX+.9)throw new Error("Parent object transform did not propagate to attached geometry: "+JSON.stringify({baselineX,movedX}));
  const undone = await execute({op:"SCENE.UNDO"});
  const undoneX=await page.evaluate(()=>{const mesh=window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).find(mesh=>mesh.name==="WF_TEST_BEVEL");mesh.computeWorldMatrix(true);return mesh.getAbsolutePosition().x;});
  if(!undone.changed||Math.abs(undoneX-baselineX)>.1)throw new Error("Scene Undo did not restore the previous object transform: "+JSON.stringify({undone,baselineX,undoneX}));
  const redone = await execute({op:"SCENE.REDO"});
  const redoneX=await page.evaluate(()=>{const mesh=window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).find(mesh=>mesh.name==="WF_TEST_BEVEL");mesh.computeWorldMatrix(true);return mesh.getAbsolutePosition().x;});
  if(!redone.changed||redoneX<baselineX+.9)throw new Error("Scene Redo did not restore the committed object transform: "+JSON.stringify({redone,baselineX,redoneX}));
  await execute({op:"SCENE.OBJECT.TRANSFORM",objectId:"fixture-assembly",transform:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}});
  await execute({op:"SCENE.COMPONENT.DETACH",componentId:"fixture-mesh-component"});
  await execute({op:"SCENE.OBJECT.DELETE",objectId:"fixture-mesh-object"});
  await execute({op:"SCENE.OBJECT.DELETE",objectId:"fixture-assembly"});
  await execute({op:"SCENE.TRANSACTION.BEGIN",transactionId:"fixture-rollback-tx",label:"Rollback fixture object"});
  await execute({op:"SCENE.OBJECT.CREATE",objectId:"fixture-rollback-object",name:"Must Roll Back"});
  const rolledBack=await execute({op:"SCENE.TRANSACTION.ROLLBACK",transactionId:"fixture-rollback-tx"});
  const sceneAfter=await execute({op:"SCENE.INSPECT"});
  if(rolledBack.document.objects.some(item=>item.id==="fixture-rollback-object")||sceneAfter.document.objects.length!==0||sceneAfter.document.components.length!==0)throw new Error("Scene rollback/delete left an unexpected object or component.");
  const sceneFixture={objectsCreated:2,componentsAttached:1,transactionCommands:"atomic",undo:undone.changed,redo:redone.changed,persistedUndo:persistedUndo.changed,persistedRedo:persistedRedo.changed,metadataRoundTrip:true,transformPropagated:movedX>=baselineX+.9,rollbackPassed:true,history:sceneAfter.history};
  // The page-level dialog handler above owns acceptance/dismissal; do not register a second handler.
  const savedReferences = await page.evaluate(async () => {
    const {saveWorldForgeReferences} = await import("/engine/v2/worldforge-reference-store.mjs?v=2-mfg-reference-intake");
    const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,0,0,0,11,73,68,65,84,120,156,99,96,0,2,0,0,5,0,1,167,90,58,77,0,0,0,0,73,69,78,68,174,66,96,130]);
    return await saveWorldForgeReferences([
      new File([png],"fixture-front.png",{type:"image/png"}),
      new File([png],"fixture-side.png",{type:"image/png"})
    ]);
  });
  const listedReferences = await execute({op:"AUTHORING.REFERENCES.LIST"});
  if (listedReferences.count < 2 || savedReferences.some(item=>!listedReferences.references.some(ref=>ref.id===item.id))) throw new Error("Typed reference listing did not expose the saved fixture IDs.");
  const planCreated = await execute({op:"AUTHORING.PLAN.CREATE",planId:"fixture-reference-plan",objectName:"Fixture authored prop",objectType:"test-prop",referenceIds:listedReferences.references.filter(ref=>savedReferences.some(item=>item.id===ref.id)).map(ref=>ref.id),units:"metres",coordinateFrame:{right:"+X",up:"+Y",forward:"+Z"}});
  if (planCreated.plan.currentStage !== "references" || planCreated.referenceProvenance.length !== 2 || planCreated.referenceProvenance.some(ref=>!ref.sha256 || ref.license!=="unspecified")) throw new Error("Authoring plan did not capture two hashed reference provenance records: "+JSON.stringify(planCreated));
  const refsDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"references",note:"Both reference views inspected and provenance checked."});
  if (refsDone.plan.currentStage !== "blockout") throw new Error("Reference stage did not advance: "+JSON.stringify(refsDone));
  const blockoutDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"blockout",note:"Blockout proportions and primary silhouette established."});
  if (blockoutDone.plan.currentStage !== "primary-forms" || !blockoutDone.receipt.geometry?.hash) throw new Error("Blockout receipt missing geometry fingerprint: "+JSON.stringify(blockoutDone));
  await execute({op:"GEOMETRY.CREATE_MESH",name:"WF_AUTHORING_PRIMARY",positions:[0,0,0,.5,0,0,0,.4,0],indices:[0,1,2],material:{color:"#718090",roughness:.7,metallic:.1},position:{x:0,y:2,z:0}});
  const primaryDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"primary-forms",note:"Primary forms added as a distinct command-created component."});
  if (primaryDone.plan.currentStage !== "details") throw new Error("Primary-form stage did not advance: "+JSON.stringify(primaryDone));
  await execute({op:"GEOMETRY.CREATE_MESH",name:"WF_AUTHORING_DETAILS",positions:[0,0,0,.15,0,0,0,.12,0],indices:[0,1,2],uvs:[0,0,1,0,0,1],colors:[1,.5,.1,1,.2,.8,.2,1,.1,.3,1,1],material:{color:"#d4a044",roughness:.4,metallic:.3},position:{x:0,y:2.5,z:0}});
  const detailsDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"details",note:"Detail geometry and vertex material attributes were added through typed commands."});
  if (detailsDone.plan.currentStage !== "technical-review") throw new Error("Detail stage did not advance: "+JSON.stringify(detailsDone));
  const technicalDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"technical-review",note:"Live audit checked finite positions and valid triangle indices for every visible mesh."});
  if (technicalDone.receipt.audit?.passed !== true || technicalDone.plan.currentStage !== "visual-review") throw new Error("Technical review did not pass live audit: "+JSON.stringify(technicalDone));
  const visualDone = await execute({op:"AUTHORING.STAGE.COMPLETE",stage:"visual-review",note:"Disposable browser fixture visual acceptance gate confirmed by the test operator."});
  if (visualDone.plan.status !== "complete") throw new Error("Authoring plan did not reach complete: "+JSON.stringify(visualDone));
  const planInspection = await execute({op:"AUTHORING.PLAN.INSPECT"});
  if (planInspection.plan.status !== "complete" || planInspection.plan.completedStages.length !== 6) throw new Error("Authoring plan inspect did not report all six receipts: "+JSON.stringify(planInspection));
  const render = await execute({ op:"INSPECT.RENDER" });
  if (typeof render.imageDataUrl !== "string" || !render.imageDataUrl.startsWith("data:image/png;base64,")) throw new Error("Render inspection did not return a PNG.");
  const png = Buffer.from(render.imageDataUrl.split(",")[1], "base64");
  if (png.length < 100 || png.subarray(0,8).toString("hex") !== "89504e470d0a1a0a") throw new Error("Render inspection returned an invalid PNG.");
  await writeFile(path.join(artifact,"render.png"), png);
  await page.evaluate(() => { const button=document.getElementById("checkLearningRules"); if(!button)throw new Error("14-view visual QA control is unavailable."); button.click(); });
  await page.waitForFunction(() => window.__WORLDFORGE_LAST_VISUAL_QA__?.viewCount === 14, null, { timeout: 120000 });
  const visualQA = await page.evaluate(() => window.__WORLDFORGE_LAST_VISUAL_QA__);
  if (typeof visualQA.contactSheet !== "string" || !visualQA.contactSheet.startsWith("data:image/png;base64,")) throw new Error("14-view visual QA did not return a contact sheet PNG.");
  const contactSheet = Buffer.from(visualQA.contactSheet.split(",")[1], "base64");
  if (contactSheet.length < 100 || contactSheet.subarray(0,8).toString("hex") !== "89504e470d0a1a0a") throw new Error("Visual QA contact sheet is not a valid PNG.");
  await writeFile(path.join(artifact,"visual-contact-sheet.png"), contactSheet);
  const report = {
    status:"passed", fixtureModelId:active.id, fixtureGLBBytes:fixture.bytes,
    authoringPlan:{...planInspection.plan,referenceProvenance:planInspection.referenceProvenance},
    authoringPlanStageReceipts:planInspection.plan.receipts,
    commands:[
      {op:"GEOMETRY.WELD",passed:true,source:weld.source,resultMesh:weld.resultMesh,vertices:weld.vertices,triangles:weld.triangles,sourceVertices:weld.sourceVertices,weldedVertices:weld.weldedVertices,removedDegenerateFaces:weld.removedDegenerateFaces,closedManifold:weld.topology.isClosedManifold,uvPreserved:weld.uvPreserved},
      {op:"GEOMETRY.FILL_HOLES",passed:true,source:fillHoles.source,resultMesh:fillHoles.resultMesh,vertices:fillHoles.vertices,triangles:fillHoles.triangles,addedTriangles:fillHoles.addedTriangles,filledLoopVertices:fillHoles.filledLoopVertices,remainingBoundaryLoops:fillHoles.remainingBoundaryLoops,closedManifold:fillHoles.topology.isClosedManifold},
      {op:"GEOMETRY.SEPARATE",passed:true,source:separate.source,componentCount:separate.componentCount,results:separate.results,sourcePreserved:separate.sourcePreserved,uvPreserved:separate.uvPreserved},
      {op:"GEOMETRY.SPLIT",passed:true,source:split.source,selected:split.selected,remainder:split.remainder,selectedFaces:split.selectedFaces,remainingFaces:split.remainingFaces,sourcePreserved:split.sourcePreserved,uvPreserved:split.uvPreserved},
      {op:"GEOMETRY.JOIN",passed:true,sources:join.sources,resultMesh:join.resultMesh,sourceMeshCount:join.sourceMeshCount,vertices:join.vertices,triangles:join.triangles,materialCount:join.materialCount,uvPreserved:join.uvPreserved,sourcesPreserved:join.sourcesPreserved},
      {op:"GEOMETRY.BOOLEAN",passed:true,operation:booleanUnion.operation,resultMesh:booleanUnion.resultMesh,vertices:booleanUnion.vertices,triangles:booleanUnion.triangles,closedManifold:booleanUnion.topology.isClosedManifold,sourcesPreserved:booleanUnion.sourcesPreserved},
      {op:"GEOMETRY.BOOLEAN",passed:true,operation:booleanDifference.operation,resultMesh:booleanDifference.resultMesh,vertices:booleanDifference.vertices,triangles:booleanDifference.triangles,closedManifold:booleanDifference.topology.isClosedManifold,sourcesPreserved:booleanDifference.sourcesPreserved},
      {op:"GEOMETRY.BOOLEAN",passed:true,operation:booleanIntersection.operation,resultMesh:booleanIntersection.resultMesh,vertices:booleanIntersection.vertices,triangles:booleanIntersection.triangles,closedManifold:booleanIntersection.topology.isClosedManifold,sourcesPreserved:booleanIntersection.sourcesPreserved},
      {op:"GEOMETRY.REMESH",passed:true,source:remesh.source,resultMesh:remesh.resultMesh,vertices:remesh.vertices,triangles:remesh.triangles,splitPasses:remesh.splitPasses},
      {op:"GEOMETRY.VOXEL_REMESH",passed:true,source:voxel.source,resultMesh:voxel.resultMesh,vertices:voxel.vertices,triangles:voxel.triangles,voxelSize:voxel.voxelSize,occupiedVoxels:voxel.occupiedVoxels,grid:voxel.grid,closedManifold:voxel.topology.isClosedManifold,uvPreserved:voxel.uvPreserved},
      {op:"GEOMETRY.SDF_REMESH",passed:true,source:sdf.source,resultMesh:sdf.resultMesh,vertices:sdf.vertices,triangles:sdf.triangles,cellSize:sdf.cellSize,bandWidth:sdf.bandWidth,samples:sdf.samples,distanceTests:sdf.distanceTests,closedManifold:sdf.topology.isClosedManifold,uvPreserved:sdf.uvPreserved},
      {op:"GEOMETRY.DECIMATE",passed:true,source:decimate.source,resultMesh:decimate.resultMesh,vertices:decimate.vertices,triangles:decimate.triangles,sourceTriangles:decimate.sourceTriangles,targetTriangles:decimate.targetTriangles,targetReached:decimate.targetReached,collapses:decimate.collapses,maxError:decimate.maxError,closedManifold:decimate.topology.isClosedManifold,uvPreserved:decimate.uvPreserved},
      {op:"GEOMETRY.QUAD_REMESH",passed:true,source:quad.source,resultMesh:quad.resultMesh,vertices:quad.vertices,triangles:quad.triangles,quads:quad.quads,quadRatio:quad.quadRatio,cellSize:quad.cellSize,featureAngleDeg:quad.featureAngleDeg,closedManifold:quad.topology.isClosedManifold,uvPreserved:quad.uvPreserved},
      {op:"GEOMETRY.BEVEL",passed:true,target:bevel.target,modifierId:bevel.id,segments:3,profile:.5,triangles:bevel.triangles,live:true},
      {op:"GEOMETRY.EXTRUDE",passed:true,source:extrude.source,resultMesh:extrude.resultMesh,vertices:extrude.vertices,triangles:extrude.triangles,selectedFaces:extrude.selectedFaces,boundaryEdges:extrude.boundaryEdges,distance:extrude.distance,closedManifold:extrude.topology.isClosedManifold},
      {op:"GEOMETRY.INSET",passed:true,source:inset.source,resultMesh:inset.resultMesh,vertices:inset.vertices,triangles:inset.triangles,faceIndex:inset.faceIndex,width:inset.width,requestedWidth:inset.requestedWidth,clamped:inset.clamped,closedManifold:inset.topology.isClosedManifold},
      {op:"GEOMETRY.BRIDGE_LOOPS",passed:true,source:bridge.source,resultMesh:bridge.resultMesh,vertices:bridge.vertices,triangles:bridge.triangles,loopACount:bridge.loopACount,loopBCount:bridge.loopBCount,resampledCount:bridge.resampledCount,segments:bridge.segments,twist:bridge.twist,alignmentOffset:bridge.alignmentOffset,quads:bridge.quads,sourceBoundaryLoops:bridge.sourceBoundaryLoops,resultBoundaryLoops:bridge.resultBoundaryLoops,closedManifold:bridge.topology.isClosedManifold},
      {op:"GEOMETRY.LOOP_CUT",passed:true,source:loopCut.source,resultMesh:loopCut.resultMesh,vertices:loopCut.vertices,triangles:loopCut.triangles,seedEdge:loopSeed,cutEdgeCount:loopCut.cutEdgeCount,automaticLoop:loopCut.automaticLoop,slide:loopCut.slide,closedManifold:loopCut.topology.isClosedManifold,sourcesPreserved:loopCut.sourcesPreserved},
      {op:"GEOMETRY.COMPONENT_TRANSFORM",passed:true,source:componentTransform.source,resultMesh:componentTransform.resultMesh,selectedVertices:componentTransform.selectedVertices,mode:componentTransform.mode,sourcePreserved:true,topologyPreserved:componentTransform.topology?.isClosedManifold??null,uvPreserved:componentTransform.uvPreserved},
      {op:"GEOMETRY.BEVEL",passed:true,source:componentEdgeBevel.source,type:componentEdgeBevel.type,modifiers:componentEdgeBevel.modifiers,discarded:discardedBevel.discarded},
      {op:"GEOMETRY.STACK.DISCARD",passed:true,discarded:discardedBevel.discarded},
      {op:"GEOMETRY.LOOP_CUT",passed:true,source:edgeSlide.source,resultMesh:edgeSlide.resultMesh,seedEdge:edgeSlide.seedEdge,cutEdgeCount:edgeSlide.cutEdgeCount,slide:edgeSlide.slide,sourcePreserved:edgeSlide.sourcesPreserved,topologyPreserved:edgeSlide.topology?.isClosedManifold??null},
      {op:"MATERIAL.TEXTURE",passed:true,channel:texture.channel,uv:texture.uv,material:texture.material},
      {op:"INSPECT.RENDER",passed:true,format:render.format,width:render.width,height:render.height,pngBytes:png.length,meshCount:render.meshCount},
      {op:"SCENE.GRAPH+TRANSACTIONS",passed:true,...sceneFixture}
    ],
    visualQA:{viewCount:visualQA.viewCount,requiredViewCount:visualQA.requiredViewCount,passed:visualQA.passed,artisticSimilarity:visualQA.artisticSimilarity,blockers:visualQA.blockers,warnings:visualQA.warnings,contactSheet:"visual-contact-sheet.png"},
    pageErrors:[...pageErrors],r4Modified:false,mainCheckpointWritten:false
  };
  if (visualQA.viewCount !== 14) throw new Error("Visual QA must capture all fourteen required views.");
  if (report.commands.length !== 25) throw new Error("Geometry fixture evidence must contain all twenty-five summarized command groups.");
  if (pageErrors.length) throw new Error("Browser page errors during geometry fixture test: " + pageErrors.join("; "));
  {
    const scenePlan = planWorldForgeProduction({ prompt: "Создай библиотеку с читальным залом, книжными стеллажами, столами и стульями" });
    if (scenePlan.status !== "ready" || scenePlan.route !== "scene-authoring" || scenePlan.sceneAuthoringPlan?.status !== "ready") {
      throw new Error("Library scene skill did not produce an executable typed plan: " + JSON.stringify({status:scenePlan.status,route:scenePlan.route,reason:scenePlan.reason}));
    }
    const sceneExecution = await executeWorldForgeSceneAuthoringPlan(scenePlan.sceneAuthoringPlan, {
      execute: command => page.evaluate(value => window.worldForgeCommandCenter.execute(value), command),
      executeBatch: commands => page.evaluate(values => window.worldForgeCommandCenter.execute({op:"BATCH.RUN",commands:values}), commands)
    });
    if (!sceneExecution.completed || sceneExecution.status !== "authored_awaiting_visual_review") {
      throw new Error("Live browser library authoring failed typed scene/geometry evidence: " + JSON.stringify({status:sceneExecution.status,error:sceneExecution.error,blockers:sceneExecution.blockers,completedCommandCount:sceneExecution.completedCommandCount,createdMeshes:sceneExecution.createdMeshes?.length}));
    }
    await mkdir(artifact, { recursive: true });
    await writeFile(path.join(artifact, "scene-authoring-live-browser.json"), JSON.stringify({
      schema:"solo.worldforge.scene-authoring-browser-fixture/v1",
      scene:scenePlan.sceneAuthoringPlan.scene,
      expected:scenePlan.sceneAuthoringPlan.expected,
      execution:{status:sceneExecution.status,completed:sceneExecution.completed,geometryGenerated:sceneExecution.geometryGenerated,typedCommandsOnly:sceneExecution.typedCommandsOnly,createdMeshes:sceneExecution.createdMeshes.length,sceneReport:sceneExecution.sceneReport,geometryReport:{passed:sceneExecution.geometryReport.passed,meshReports:sceneExecution.geometryReport.audit.reports.length}},
      visualApproval:"not-performed"
    },null,2)+"\n");
    if (pageErrors.length) throw new Error("Browser page errors during live scene authoring: "+pageErrors.join("; "));
    console.log("Live typed library scene authoring fixture PASS:", JSON.stringify({meshCount:sceneExecution.createdMeshes.length,scene:scenePlan.sceneAuthoringPlan.scene.id,sceneGraph:sceneExecution.sceneReport.passed,geometryAudit:sceneExecution.geometryReport.passed}));
  }

  await writeFile(path.join(artifact,"summary.json"), JSON.stringify(report,null,2)+"\n");
  await writeSummary({status:"geometry-fixture-passed",projectId:"worldforge-geometry-test-fixture",result:{completedStage:{action:"twenty-five-group isolated geometry and scene-graph fixture"},commandResult:report},pageErrors});
  if (checkpoint) {
    const reopened = await page.evaluate(async id => window.worldForgeCommandCenter.execute({ op: "PROJECT.OPEN_SHARED", projectId: id, version: "latest" }), projectId);
    if (!reopened?.ok || reopened.readOnly !== false || reopened.id !== projectId) throw new Error("Generic PROJECT.OPEN_SHARED fixture failed: " + JSON.stringify(reopened));
    const saved = await page.evaluate(async () => window.worldForgeCommandCenter.execute({ op: "PROJECT.SAVE" }));
    if (!saved?.ok || saved.modelId !== projectId || !saved.glb?.base64 || saved.checkpoint?.modelId !== projectId) throw new Error("Generic PROJECT.SAVE fixture failed project identity checks.");
    const restored = await page.evaluate(async checkpoint => window.worldForgeCommandCenter.execute({ op: "PROJECT.CHECKPOINT.RESTORE", checkpoint }), checkpoint);
    if (!restored?.ok || restored.modelId !== projectId || restored.restored?.modelId !== projectId) throw new Error("Generic PROJECT.CHECKPOINT.RESTORE fixture failed: " + JSON.stringify(restored));
  }
  console.log("Isolated geometry fixture passed; disposable project session only, no MAIN project checkpoint was written.");

}

async function runDirectModelerCommand({ page, before, profile, pageErrors, commandJson }) {
  if (commandJson.length > 200000) throw new Error("Command JSON exceeds the 200 KB safety limit.");
  let command;
  try { command = JSON.parse(commandJson); }
  catch (error) { throw new Error("WORLDFORGE_COMMAND_JSON is not valid JSON: " + error.message); }
  if (!command || typeof command !== "object" || Array.isArray(command) || typeof command.op !== "string") {
    throw new Error("A command must be a JSON object with a string op.");
  }
  const audit = await page.evaluate(value => {
    const center = window.worldForgeCommandCenter;
    if (!center?.execute || !center?.help) throw new Error("WorldForge Command Center is unavailable.");
    const capabilities = center.help().capabilities || {};
    const inspect = item => {
      if (!item || typeof item !== "object" || Array.isArray(item) || typeof item.op !== "string") {
        throw new Error("Every command must be a typed command object with op.");
      }
      const capability = capabilities[item.op];
      if (!capability || capability.status !== "implemented") {
        throw new Error("Command is not marked implemented by the modeler: " + item.op);
      }
      if (item.op === "BATCH.RUN") {
        if (!Array.isArray(item.commands) || !item.commands.length || item.commands.length > 50) {
          throw new Error("BATCH.RUN requires 1–50 validated child commands.");
        }
        return item.commands.some(inspect);
      }
      return capability.mutates === true;
    };
    return { mutates: inspect(value), schema: center.schema, version: center.version };
  }, command);
  console.log("Direct modeler command:", JSON.stringify({ op: command.op, mutates: audit.mutates, schema: audit.schema, version: audit.version }));
  const result = await page.evaluate(async value => window.worldForgeCommandCenter.execute(value), command);
  if (result?.ok === false) throw new Error("Modeler rejected command: " + JSON.stringify(result));
  let commandResult = result;
  const renderResults = result?.imageDataUrl ? [result] : (result?.results || []).map(item => item?.result).filter(item => typeof item?.imageDataUrl === "string");
  const renderNames = ["front", "reverse", "three-quarter"];
  const renderEvidence = {};
  if (renderResults.length) {
    const artifactDir = path.resolve("artifacts/worldforge-command");
    const renderDir = path.join(projectDir, "renders");
    await mkdir(artifactDir, { recursive: true });
    await mkdir(renderDir, { recursive: true });
    for (let index = 0; index < renderResults.length; index++) {
      const item = renderResults[index];
      if (!item.imageDataUrl.startsWith("data:image/png;base64,")) throw new Error("INSPECT.RENDER returned an unsupported image payload.");
      const imageBytes = Buffer.from(item.imageDataUrl.split(",")[1], "base64");
      if (imageBytes.length < 100 || imageBytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("INSPECT.RENDER returned an invalid PNG payload.");
      const name = renderNames[index] || `view-${index + 1}`;
      const fileName = name + ".png";
      await writeFile(path.join(artifactDir, fileName), imageBytes);
      await writeFile(path.join(renderDir, fileName), imageBytes);
      renderEvidence[name] = { bytes: imageBytes.length, width: item.width || 360, height: item.height || 360, modelId: projectId, path: "renders/" + fileName };
    }
    const strip = item => { if (!item) return item; const { imageDataUrl, ...clean } = item; return clean; };
    commandResult = result?.results
      ? { ...result, results: result.results.map(entry => ({ ...entry, result: strip(entry.result) })) }
      : strip(result);
  }
  if (!audit.mutates) {
    await writeSummary({ status: "command-readonly-passed", before, result: { completedStage: { action: command.op }, payload: commandResult }, command, pageErrors });
    console.log("Read-only command completed; no model files were changed.");
    return;
  }
  const postCommandAudit = audit.mutates ? await page.evaluate(async () => window.worldForgeCommandCenter.execute({ op: "AUDIT.GEOMETRY", target: "all" })) : null;
  if (audit.mutates && (!postCommandAudit?.ok || postCommandAudit.passed !== true)) {
    throw new Error("Post-command geometry audit failed; checkpoint was not saved: " + JSON.stringify(postCommandAudit));
  }
  const model = await page.evaluate(async () => {
    const saved = await window.worldForgeCommandCenter.execute({ op: "PROJECT.SAVE" });
    if (!saved?.ok) throw new Error("Typed PROJECT.SAVE failed.");
    return { glb: saved.glb, checkpoint: saved.checkpoint, metadata: saved.metadata };
  });
  if (model.checkpoint.modelId !== profile.projectId || !model.glb?.base64) {
    throw new Error("Command export does not match the selected project; checkpoint was not saved.");
  }
  const after = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspectAutomation());
  const childResults = (result?.results || []).map(item => item?.result).filter(Boolean);
  const geometryAudit = childResults.find(item => item.command === "AUDIT.GEOMETRY" && Array.isArray(item.reports));
  const planResult = [...childResults].reverse().find(item => item.plan?.id);
  const referenceResult = childResults.find(item => Array.isArray(item.referenceProvenance));
  const wrappedResult = {
    completedStage: { action: "COMMAND:" + command.op },
    commandResult,
    ...(Object.keys(renderEvidence).length ? { renderEvidence } : {}),
    ...(postCommandAudit ? { geometryAudit: postCommandAudit } : geometryAudit ? { geometryAudit } : {}),
    ...(planResult?.plan ? { authoringPlan: planResult.plan } : {}),
    ...(referenceResult?.referenceProvenance ? { referenceProvenance: referenceResult.referenceProvenance } : {})
  };
  await persistMainCheckpoint({ model, before, after, result: wrappedResult, pageErrors });
  await writeSummary({ status: "command-saved-to-main", before, after, result: wrappedResult, command, pageErrors });
  console.log("Verified modeler command saved as a new checkpoint for selected project on MAIN:", projectId);
}

async function runTec9ReferenceCopy({ page, context, pageErrors, before, profile }) {
  await mkdir(artifactDir, { recursive: true });
  const referenceUrls = [
    ["left", "https://images.guns.com/prod/2021/02/15/58-TEC-9-12712-1.jpg?imwidth=700"],
    ["right", "https://image.invaluable.com/housePhotos/bradfordsauction/35/715335/H22021-L275871354_original.jpg"]
  ];
  const localReferences = {};
  for (const [side, url] of referenceUrls) {
    const refPage = await context.newPage();
    await refPage.goto(url, { waitUntil: "load", timeout: 60000 });
    await refPage.waitForFunction(() => document.images.length > 0 && document.images[0].complete && document.images[0].naturalWidth > 0, null, { timeout: 30000 });
    const file = path.join(artifactDir, `reference-${side}.png`);
    await refPage.locator("img").first().screenshot({ path: file });
    localReferences[side] = file;
    await refPage.close();
  }
  await page.locator("#mfgLocalLeftReference").setInputFiles(localReferences.left);
  await page.locator("#mfgLocalRightReference").setInputFiles(localReferences.right);
  await page.waitForFunction(() => {
    const refs = window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls || [];
    return refs.filter(item => item.localReferenceId).length === 2;
  }, null, { timeout: 30000 });

  const execute = async command => {
    const response = await page.evaluate(async value => window.worldForgeCommandCenter.execute(value), command);
    if (!response?.ok) throw new Error(`${command.op} failed: ${JSON.stringify(response)}`);
    return response;
  };
  const confirmation = await execute({ op: "MFG.REFERENCE.CONFIRM" });
  const analysis = await execute({ op: "REFERENCE.ANALYZE", observations: {
    "tec9-original-left": [
      "округлый верхний корпус с непрерывной верхней линией",
      "короткая открытая передняя секция без перфорированного кожуха",
      "наклонная полимерная рукоять и прямой съёмный магазин"
    ],
    "tec9-original-right": [
      "округлый верхний корпус с тонким боковым швом и малыми крепёжными точками",
      "передний цилиндрический кожух с крупными круглыми отверстиями",
      "прямой магазин и наклонная текстурированная рукоять"
    ]
  }});
  const alignment = await execute({ op: "REFERENCE.ALIGN", lengthMm: 330, axisMap: { length: "x", height: "y", width: "z" } });
  const autopilotBefore = await execute({ op: "AUTOPILOT.INSPECT" });
  if (autopilotBefore.currentStage && autopilotBefore.currentStage !== "blockout") {
    throw new Error("TEC-9 reference-copy pass requires blockout stage; current stage is " + autopilotBefore.currentStage);
  }

  const inventoryBefore = await execute({ op: "INSPECT.COMPONENT", target: "all" });
  const componentMap = new Map((inventoryBefore.components || []).map(component => [component.semantic?.id, component]));
  const baseline = await execute({ op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  if (!Number.isFinite(baseline.minIoU)) throw new Error("Baseline reference silhouette check did not produce an IoU score.");
  const baselineFrames = await page.evaluate(() => window.__TEC9_LAST_SILHOUETTE_DATA_URLS__ || {});
  for (const [viewId, dataUrl] of Object.entries(baselineFrames)) {
    const encoded = dataUrl.split(",")[1];
    if (encoded) await writeFile(path.join(artifactDir, `silhouette-before-${viewId}.png`), Buffer.from(encoded, "base64"));
  }
  const frameCamera = async inventory => {
    const components = inventory.components || [];
    const bounds = components.reduce((acc, component) => {
      const b = component.worldBounds; if (!b) return acc;
      for (const axis of ["x", "y", "z"]) { acc.min[axis] = Math.min(acc.min[axis], b.min[axis]); acc.max[axis] = Math.max(acc.max[axis], b.max[axis]); }
      return acc;
    }, { min: { x: Infinity, y: Infinity, z: Infinity }, max: { x: -Infinity, y: -Infinity, z: -Infinity } });
    const center = { x: (bounds.min.x + bounds.max.x) / 2, y: (bounds.min.y + bounds.max.y) / 2, z: (bounds.min.z + bounds.max.z) / 2 };
    const size = { x: bounds.max.x - bounds.min.x, y: bounds.max.y - bounds.min.y, z: bounds.max.z - bounds.min.z };
    await page.evaluate(({ center, size }) => {
      const ws = window.__WORLDFORGE_WORKSPACE__, scene = ws.scene, B = window.BABYLON, camera = scene.activeCamera;
      const canvas = scene.getEngine().getRenderingCanvas(), aspect = Math.max(.5, (canvas?.width || 1) / Math.max(1, canvas?.height || 1));
      const extent = Math.max(size.y / 2, size.x / (2 * aspect)) * 1.15;
      camera.mode = B.Camera.ORTHOGRAPHIC_CAMERA; camera.orthoLeft = -extent * aspect; camera.orthoRight = extent * aspect; camera.orthoTop = extent; camera.orthoBottom = -extent;
      camera.setTarget(new B.Vector3(center.x, center.y, center.z)); camera.alpha = Math.PI * 1.5; camera.beta = Math.PI / 2; camera.radius = Math.max(1, Math.hypot(size.x, size.y, size.z) * 2.2);
    }, { center, size });
    await page.waitForTimeout(500);
  };
  await frameCamera(inventoryBefore);
  await page.locator("#view").screenshot({ path: path.join(artifactDir, "model-before.png") });

  const operations = [
    { target: "tec9.magazine", vector: { x: .90, y: .68, z: .90 }, pivotMode: "top" },
    { target: "tec9.magazine-floorplate", vector: { x: .90, y: .90, z: .90 }, pivotMode: "top" },
    { target: "tec9.grip", vector: { x: .90, y: .80, z: .90 }, pivotMode: "top" },
    { target: "tec9.lower", vector: { x: .98, y: .90, z: .95 }, pivotMode: "top" },
    { target: "tec9.receiver", vector: { x: 1, y: .90, z: .95 }, pivotMode: "top" },
    { target: "tec9.shroud", vector: { x: .98, y: .90, z: .90 }, pivotMode: "rear" }
  ];

  const applied = [], bevelWarnings = [];
  for (const operation of operations) {
    const component = componentMap.get(operation.target);
    if (!component?.localBounds) throw new Error("Reference-copy target has no local geometry bounds: " + operation.target);
    const modelBounds = component.localBounds, min = modelBounds.min, max = modelBounds.max, pad = .001;
    const region = { shape: "box", min: { x: min.x - pad, y: min.y - pad, z: min.z - pad }, max: { x: max.x + pad, y: max.y + pad, z: max.z + pad } };
    const pivot = operation.pivotMode === "top" ? { x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 } : operation.pivotMode === "rear" ? { x: min.x, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 } : { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
    const deform = await execute({ op: "GEOMETRY.DEFORM", target: operation.target, space: "local", deformMode: "scale", region, vector: operation.vector, pivot, falloff: 0 });
    let bevel = null;
    if (operation.bevel) {
      try { bevel = await execute({ op: "GEOMETRY.BEVEL", target: operation.target, width: operation.bevel }); }
      catch (error) { bevelWarnings.push({ target: operation.target, error: error.message }); }
    }
    const appliedStack = await execute({ op: "GEOMETRY.STACK.APPLY" });
    applied.push({ target: operation.target, vector: operation.vector, pivot, localBounds: modelBounds, bevel: operation.bevel || null, deform, bevelApplied: !!bevel, appliedStack });
  }

  const inventoryAfterLocal = await execute({ op: "INSPECT.COMPONENT", target: "all" });
  const worldBounds = inventoryAfterLocal.components.reduce((acc, component) => {
    const bounds = component.worldBounds; if (!bounds) return acc;
    for (const axis of ["x", "y", "z"]) { acc.min[axis] = Math.min(acc.min[axis], bounds.min[axis]); acc.max[axis] = Math.max(acc.max[axis], bounds.max[axis]); }
    return acc;
  }, { min: { x: Infinity, y: Infinity, z: Infinity }, max: { x: -Infinity, y: -Infinity, z: -Infinity } });
  const currentLength = worldBounds.max.x - worldBounds.min.x;
  const referenceLength = 330 / 1000;
  const referenceScale = referenceLength / currentLength;
  if (!Number.isFinite(referenceScale) || referenceScale < .4 || referenceScale > .9) throw new Error("Reference scale is outside the safe TEC-9 range: " + referenceScale);
  const rootScale = await execute({ op: "MODEL.ROOT.SCALE", scale: { x: referenceScale, y: referenceScale, z: referenceScale }, mode: "relative" });
  const inventoryAfter = await execute({ op: "INSPECT.COMPONENT", target: "all" });

  const geometryAudit = await execute({ op: "AUDIT.GEOMETRY", target: "all" });
  const afterCheck = await execute({ op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  await frameCamera(inventoryAfter);
  await page.locator("#view").screenshot({ path: path.join(artifactDir, "model-after.png") });
  const diagnostic = page.locator("#mfgSilhouetteDiagnostic");
  if (await diagnostic.count() && await diagnostic.isVisible().catch(() => false)) {
    await diagnostic.screenshot({ path: path.join(artifactDir, "silhouette-diagnostic.png") });
  }

  const improvement = afterCheck.minIoU - baseline.minIoU;
  const afterFrames = await page.evaluate(() => window.__TEC9_LAST_SILHOUETTE_DATA_URLS__ || {});
  for (const [viewId, dataUrl] of Object.entries(afterFrames)) {
    const encoded = dataUrl.split(",")[1];
    if (encoded) await writeFile(path.join(artifactDir, `silhouette-after-${viewId}.png`), Buffer.from(encoded, "base64"));
  }
  const diagnosticDataUrl = await page.locator("#mfgSilhouetteDiagnostic").evaluate(canvas => canvas.toDataURL("image/png")).catch(() => null);
  if (diagnosticDataUrl?.startsWith("data:image/png;base64,")) await writeFile(path.join(artifactDir, "silhouette-diagnostic.png"), Buffer.from(diagnosticDataUrl.split(",")[1], "base64"));
  await writeFile(path.join(artifactDir, "model-inspection.json"), JSON.stringify({ before, baseline, afterCheck, improvement, rootScale, inventoryBefore, inventoryAfterLocal, inventoryAfter, operations: applied, pageErrors }, null, 2) + "\n");
  const finalBounds = inventoryAfter.components.reduce((acc, component) => { const b=component.worldBounds; if(!b)return acc; acc.minX=Math.min(acc.minX,b.min.x); acc.maxX=Math.max(acc.maxX,b.max.x); return acc; }, {minX:Infinity,maxX:-Infinity});
  const finalLengthMm = (finalBounds.maxX-finalBounds.minX)*1000;
  if (Math.abs(finalLengthMm-330)>2) throw new Error("Reference length check failed: " + finalLengthMm + " mm.");
  const auditPayload = geometryAudit.result || geometryAudit;
  const auditBlockers = auditPayload.blockers || auditPayload.issues || [];
  if (geometryAudit.ok === false || auditPayload.valid === false || auditBlockers.length) {
    throw new Error("Geometry audit blocked the reference-copy draft: " + JSON.stringify(geometryAudit));
  }
  if (!Number.isFinite(afterCheck.minIoU) || improvement < .025) {
    throw new Error("Reference-copy pass did not improve the minimum silhouette IoU enough; baseline=" + baseline.minIoU + ", after=" + afterCheck.minIoU);
  }

  const model = await page.evaluate(async ({ referenceCopy }) => {
    const workspace = window.__WORLDFORGE_WORKSPACE__;
    const glb = await workspace.exportGLBBase64();
    const checkpoint = await workspace.exportMfgCheckpoint();
    const metadata = workspace.getRemoteStateMetadata();
    const stripLocal = value => {
      if (Array.isArray(value)) return value.map(stripLocal);
      if (value && typeof value === "object") {
        const out = {};
        for (const [key, child] of Object.entries(value)) if (!["localReferenceId", "localReferenceDataUrl", "localReferenceBlob"].includes(key)) out[key] = stripLocal(child);
        return out;
      }
      return value;
    };
    checkpoint.lowPolyBase64 = undefined;
    const cleanMetadata = stripLocal(metadata);
    cleanMetadata.worldForgeTec9ReferenceCopy = referenceCopy;
    return { glb, checkpoint: stripLocal(checkpoint), metadata: cleanMetadata };
  }, { referenceCopy: { schema: "solo.worldforge.tec9-reference-copy/v1", status: afterCheck.passed ? "silhouette-passed-awaiting-manual-review" : "draft", baselineMinIoU: baseline.minIoU, afterMinIoU: afterCheck.minIoU, improvement, referenceLengthMm: 330, referenceScale, rootScale, finalLengthMm, threshold: afterCheck.threshold, operations: applied.map(item => ({ target: item.target, vector: item.vector, bevel: item.bevelApplied ? item.bevel : null })), bevelWarnings, createdAt: new Date().toISOString() } });
  if (!model.glb?.base64 || model.checkpoint.modelId !== projectId) throw new Error("Reference-copy export does not match protected R4 project.");
  const after = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspectAutomation());
  const result = { completedStage: { action: "TEC9.REFERENCE.COPY" }, confirmation, analysis, alignment, baseline, afterCheck, improvement, referenceScale, rootScale, finalLengthMm, geometryAudit, operations: applied, bevelWarnings };
  await writeFile(path.join(artifactDir, "model-inspection.json"), JSON.stringify({ before, after, baseline, afterCheck, improvement, referenceScale, finalLengthMm, geometryAudit, inventoryBefore, inventoryAfter, operations: applied, bevelWarnings, pageErrors }, null, 2) + "\n");
  await persistMainCheckpoint({ model, before, after, result, pageErrors });
  await writeSummary({ status: "stage-saved", version: (Number(JSON.parse(await readFile(metadataFile, "utf8")).version) || 1), before, after, result, pageErrors });
  console.log("TEC-9 R4 reference-copy draft saved. IoU:", baseline.minIoU, "→", afterCheck.minIoU);
}

async function persistMainCheckpoint({ model, before, after, result, pageErrors }) {
  await mkdir(path.join(projectDir, "versions"), { recursive: true });
  await mkdir(automationDir, { recursive: true });
  const metadata = JSON.parse(await readFile(metadataFile, "utf8"));
  const index = JSON.parse(await readFile(indexFile, "utf8"));
  const currentVersion = Number(metadata.version) || 1;
  const previousTag = "v" + String(currentVersion).padStart(4, "0");
  const previousGlb = path.join(projectDir, "versions", previousTag + ".glb");
  const previousJson = path.join(projectDir, "versions", previousTag + ".json");
  const previousCheckpoint = path.join(projectDir, "versions", previousTag + ".checkpoint.json");
  const previousLowPoly = path.join(projectDir, "versions", previousTag + ".low-poly.glb");
  if (!existsSync(previousGlb)) await copyFile(path.join(projectDir, "model.glb"), previousGlb);
  if (existsSync(checkpointFile) && !existsSync(previousCheckpoint)) await copyFile(checkpointFile, previousCheckpoint);
  if (existsSync(lowPolyFile) && !existsSync(previousLowPoly)) await copyFile(lowPolyFile, previousLowPoly);
  if (!existsSync(previousJson)) await copyFile(metadataFile, previousJson);
  if (existsSync(previousJson)) {
    const previousMetadata = JSON.parse(await readFile(previousJson, "utf8"));
    if (previousMetadata.metadata?.mfgCheckpoint) {
      previousMetadata.metadata.mfgCheckpoint.path = "versions/" + previousTag + ".checkpoint.json";
      previousMetadata.metadata.mfgCheckpoint.lowPolyAsset = existsSync(previousLowPoly) ? "versions/" + previousTag + ".low-poly.glb" : null;
      await writeFile(previousJson, JSON.stringify(previousMetadata, null, 2) + "\n");
    }
  }

  const nextVersion = currentVersion + 1;
  const nextTag = "v" + String(nextVersion).padStart(4, "0");
  const now = new Date().toISOString();
  const checkpoint = { ...model.checkpoint, lowPolyBase64: undefined, savedAt: now, stageBefore: before.currentStage, stageAfter: after.currentStage, stageResult: result };
  await writeFile(checkpointFile, JSON.stringify(checkpoint, null, 2) + "\n");
  if (model.checkpoint.lowPolyBase64) {
    await writeFile(lowPolyFile, Buffer.from(model.checkpoint.lowPolyBase64, "base64"));
  } else if (existsSync(lowPolyFile)) {
    await unlink(lowPolyFile);
  }
  const mainGlb = Buffer.from(model.glb.base64, "base64");
  if (mainGlb.length < 1000 || mainGlb.subarray(0, 4).toString() !== "glTF") throw new Error("Exported main GLB failed its binary header check.");
  await writeFile(path.join(projectDir, "model.glb"), mainGlb);
  const updatedMetadata = {
    ...metadata,
    version: nextVersion,
    updatedAt: now,
    asset: "model.glb",
    metadata: {
      ...(metadata.metadata || {}),
      ...model.metadata,
      ...(result.renderEvidence ? { renderEvidence: result.renderEvidence } : {}),
      ...(result.geometryAudit ? { geometryAudit: result.geometryAudit, meshCount: result.geometryAudit.reports.length } : {}),
      ...(result.authoringPlan ? { authoringPlan: result.authoringPlan } : {}),
      ...(result.referenceProvenance ? { referenceProvenance: result.referenceProvenance, sourceReferences: result.referenceProvenance.map(item => item.sourceUrl).filter(Boolean) } : {}),
      mfgCheckpoint: { schemaVersion: 1, path: "automation/checkpoint.json", lowPolyAsset: model.checkpoint.lowPolyBase64 ? "automation/low-poly.glb" : null, savedAt: now, currentStage: after.currentStage, completed: after.completed, total: after.total }
    }
  };
  await writeFile(metadataFile, JSON.stringify(updatedMetadata, null, 2) + "\n");
  const versionGlb = path.join(projectDir, "versions", nextTag + ".glb");
  const versionJson = path.join(projectDir, "versions", nextTag + ".json");
  await copyFile(path.join(projectDir, "model.glb"), versionGlb);
  await copyFile(metadataFile, versionJson);
  const project = index.projects.find(item => item.id === projectId);
  if (!project) throw new Error("Selected project is missing from MAIN index: " + projectId);
  project.version = nextVersion;
  project.updatedAt = now;
  project.asset = "./" + projectId + "/model.glb";
  await writeFile(indexFile, JSON.stringify(index, null, 2) + "\n");
  await writeSummary({ status: "stage-saved", version: nextVersion, before, after, result, pageErrors });

  execFileSync("git", ["config", "user.name", "github-actions[bot]"]);
  execFileSync("git", ["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
  execFileSync("git", ["add", projectDir, indexFile]);
  execFileSync("git", ["commit", "-m", `WorldForge ${projectId} checkpoint v${nextVersion}: ${after.currentStage}`]);
  execFileSync("git", ["push", "origin", "HEAD:main"]);
  console.log(`Saved ${projectId} v${nextVersion} and checkpoint to MAIN. Stage: ${before.currentStage} → ${after.currentStage}.`);
}

async function dispatchNextRun() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is unavailable; cannot queue the next stage.");
  const response = await fetch(`https://api.github.com/repos/${repository}/actions/workflows/worldforge-github-runner.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main" })
  });
  if (!response.ok) throw new Error(`Could not queue next stage: HTTP ${response.status} ${await response.text()}`);
}

async function writeSummary(data) {
  const summary = process.env.GITHUB_STEP_SUMMARY;
  const lines = [
    "# WorldForge GitHub Runner",
    "",
    `- Project: ${data.projectId || projectId}`,
    `- Status: ${data.status}`,
    data.before ? `- Stage before: ${data.before.currentStage} (${data.before.completed}/${data.before.total})` : "",
    data.after ? `- Stage after: ${data.after.currentStage} (${data.after.completed}/${data.after.total})` : "",
    data.version ? `- MAIN version: v${data.version}` : "",
    data.error ? `- Error: ${data.error}` : "",
    data.result ? `- Verified action: ${data.result.completedStage?.action || "AUTOPILOT.RUN_CURRENT_STAGE"}` : "",
    data.command ? `- Submitted command: ${JSON.stringify(data.command)}` : "",
    data.result?.payload !== undefined ? `- Read-only result: ${JSON.stringify(data.result.payload).slice(0, 12000)}` : "",
    data.result?.commandResult !== undefined ? `- Command result: ${JSON.stringify(data.result.commandResult).slice(0, 12000)}` : "",
    data.pageErrors?.length ? `- Browser errors: ${data.pageErrors.join("; ")}` : "- Browser page errors: none observed",
    "",
    "The original R4 model, checkpoint, and derived low-poly artifact are preserved under their versioned history paths."
  ].filter(Boolean);
  if (summary) await writeFile(summary, lines.join("\n") + "\n");
  const machineSummary = { ...data, projectId: data.projectId || projectId, remoteCommandId: process.env.WORLDFORGE_REMOTE_COMMAND_ID || null, recordedAt: new Date().toISOString() };
  const machineSummaryDir = path.resolve("artifacts/worldforge-command");
  await mkdir(machineSummaryDir, { recursive: true });
  await writeFile(path.join(machineSummaryDir, "runner-summary.json"), JSON.stringify(machineSummary, null, 2) + "\n");
  console.log(lines.join("\n"));
}
