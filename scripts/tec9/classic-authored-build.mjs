// Execute the fresh authored package through the real blue Modeler command center.
// Save two editable shared projects (world + viewmodel) and capture actual Modeler evidence.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { commands, manifest, TEC9_CLASSIC_ID, TEC9_CLASSIC_NAME } from "./classic-authored-commands.mjs";

const root = process.cwd();
const evidence = path.resolve("docs/evidence/tec9-classic");
const projects = path.resolve("engine/v2/generated/worldforge-projects");
const ids = {
  world: "tec9-classic-world-20261229",
  viewmodel: "tec9-classic-viewmodel-20261229"
};
const referenceSources = [
  { viewId: "tec9-original-left", url: "https://cdn.rockislandauction.com/dev_cdn/2025/417.jpg", input: "#mfgLocalLeftReference", file: "TEC9_RockIsland_Lot417_left_profile.jpg" },
  { viewId: "tec9-original-right", url: "https://cdn.rockislandauction.com/dev_cdn/2025/thumbs/417-1.jpg?cachebust=2019-09-19T17%3A05%3A53.000Z", input: "#mfgLocalRightReference", file: "TEC9_RockIsland_Lot417_right_profile.jpg" }
];
const observations = {
  "tec9-original-left": [
    "rounded horizontal upper receiver with a continuous top line",
    "short forward cylindrical shroud with shallow external vent marks",
    "rearward angled polymer grip and separate straight magazine"
  ],
  "tec9-original-right": [
    "rounded rear receiver cap and compact upper receiver profile",
    "broad angled grip with inset textured side panels",
    "straight magazine below the frame, separate from the grip silhouette"
  ]
};
const referenceAlignment = { lengthMm: 318, axisMap: { length: "x", height: "y", width: "z" } };
const referenceTemp = path.resolve("/tmp/tec9-classic-reference-images");

const mime = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    const file = path.resolve(root, "." + decodeURIComponent(req.url.split("?")[0]));
    if (!file.startsWith(root + path.sep)) throw new Error("blocked");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(4179, "127.0.0.1", resolve));
const base = "http://127.0.0.1:4179/engine/v2/worldforge-reference.html?view=editor&wfui=1.0";
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const report = {
  schema: "worldforge.tec9-classic-authoring-report/v1",
  authoringPackage: TEC9_CLASSIC_ID,
  componentCount: commands.length,
  components: manifest.components,
  projects: {},
  views: [],
  pageErrors: [],
  failures: [],
  complete: false
};
const run = async (page, command) => {
  const result = await page.evaluate(c => window.worldForgeCommandCenter.execute(c), command);
  if (!result || result.ok !== true) throw new Error(command.op + " failed: " + JSON.stringify(result));
  return result;
};
const waitReady = page => page.waitForFunction(() => !!window.worldForgeCommandCenter?.execute, null, { timeout: 90000 });
const prepareTec9References = async page => {
  const initial = await run(page, { op: "AUTOPILOT.INSPECT" });
  if (initial.currentStage === "method") await run(page, { op: "AUTOPILOT.RUN_CURRENT_STAGE" });
  const stage = await run(page, { op: "AUTOPILOT.INSPECT" });
  if (stage.currentStage !== "references") throw new Error("TEC-9 reference stage expected, got " + stage.currentStage);
  await mkdir(referenceTemp, { recursive: true });
  const evidence = [];
  for (const reference of referenceSources) {
    const imported = await run(page, { op: "MFG.REFERENCE.IMPORT", viewId: reference.viewId });
    if (imported.stored !== true) throw new Error("MFG metadata import failed for " + reference.viewId);
    const refPage = await browser.newPage();
    try {
      const response = await refPage.goto(reference.url, {
        waitUntil: "domcontentloaded", timeout: 30000,
        referer: "https://www.rockislandauction.com/detail/2025/417/intratec-tec9-semiautomatic-pistol-with-accessories"
      });
      if (response && response.status() >= 400) throw new Error("Reference HTTP " + response.status() + " for " + reference.viewId);
      await refPage.waitForFunction(() => document.images.length > 0 && document.images[0].complete && document.images[0].naturalWidth > 0, null, { timeout: 20000 });
      const prepared = await refPage.evaluate(() => {
        const image = document.images[0];
        const scale = Math.min(1, 1400 / image.naturalWidth, 1400 / image.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return { dataUrl: canvas.toDataURL("image/jpeg", .9), naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, width: canvas.width, height: canvas.height };
      });
      const bytes = Buffer.from(prepared.dataUrl.split(",")[1], "base64");
      if (bytes.length > 14 * 1024 * 1024) throw new Error("Reference exceeds safe upload size: " + reference.viewId);
      const file = path.join(referenceTemp, reference.file);
      await writeFile(file, bytes);
      await page.locator(reference.input).setInputFiles(file);
      await page.waitForFunction(viewId => {
        const refs = window.__WORLDFORGE_WORKSPACE__?.getRemoteStateMetadata?.().mfgReferenceUrls || [];
        return refs.some(item => item.id === viewId && item.localReferenceId);
      }, reference.viewId, { timeout: 45000 });
      evidence.push({
        viewId: reference.viewId, url: reference.url,
        responseStatus: response?.status() ?? null,
        naturalWidth: prepared.naturalWidth, naturalHeight: prepared.naturalHeight,
        uploadedWidth: prepared.width, uploadedHeight: prepared.height,
        uploadedBytes: bytes.length, uploadedLocally: true,
        metadataImportedByTypedCommand: true
      });
    } finally { await refPage.close(); }
  }
  const confirmed = await run(page, { op: "MFG.REFERENCE.CONFIRM" });
  const analysis = await run(page, { op: "REFERENCE.ANALYZE", observations });
  const alignment = await run(page, { op: "REFERENCE.ALIGN", ...referenceAlignment });
  const after = await run(page, { op: "AUTOPILOT.INSPECT" });
  if (after.currentStage !== "blockout") throw new Error("TEC-9 did not advance to Blockout after reference analysis/alignment: " + after.currentStage);
  return { imports: referenceSources.map(item => item.viewId), evidence, confirmed, analysis, alignment, currentStage: after.currentStage };
};
const openFreshPage = async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", error => report.pageErrors.push(error.message));
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await waitReady(page);
  return page;
};
const saveProject = async (page, id, name, kind) => {
  await run(page, { op: "PROJECT.CREATE", modelId: id, name });
  for (const command of commands) await run(page, command);
  const audit = await run(page, { op: "AUDIT.GEOMETRY", target: "all" });
  if (audit.passed !== true) throw new Error(kind + " geometry audit failed: " + JSON.stringify(audit));
  const inspection = await run(page, { op: "MODEL.INSPECT" });
  const saved = await run(page, { op: "PROJECT.SAVE" });
  const glb = Buffer.from(saved.glb?.base64 || "", "base64");
  if (glb.subarray(0, 4).toString() !== "glTF") throw new Error(kind + " PROJECT.SAVE returned no valid GLB");
  const now = new Date().toISOString();
  const metadata = {
    schema: "solo.worldforge.shared-project/v1",
    id, name, modelId: id, version: 1, createdAt: now, updatedAt: now, asset: "model.glb",
    metadata: {
      modelName: name, modelId: id, meshCount: commands.length,
      authoringPackage: TEC9_CLASSIC_ID, geometryChangedOnlyThroughTypedCommands: true,
      visualAcceptance: "pending-independent-review",
      materialMaps: "PBR material values authored; baked texture maps not claimed",
      projectKind: kind,
      ...(kind === "viewmodel" ? { runtimeTransform: { position: [0.16, -0.27, 0.68], rotation: [0, Math.PI / 2, 0], scale: 1.3 } } : {})
    }
  };
  const dir = path.join(projects, id);
  await mkdir(path.join(dir, "versions"), { recursive: true });
  for (const [file, body] of [
    ["model.glb", glb],
    ["versions/v0001.glb", glb],
    ["metadata.json", JSON.stringify(metadata, null, 2) + "\n"],
    ["versions/v0001.json", JSON.stringify(metadata, null, 2) + "\n"]
  ]) await writeFile(path.join(dir, file), body);
  if (kind === "viewmodel") {
    const runtimeManifest = {
      version: 1,
      weapons: [{
        id: "tec9-classic",
        file: "model.glb",
        transform: { position: [0.16, -0.27, 0.68], rotation: [0, Math.PI / 2, 0], scale: 1.3 }
      }]
    };
    await writeFile(path.join(dir, "manifest.json"), JSON.stringify(runtimeManifest, null, 2) + "\n");
  }
  report.projects[kind] = {
    id, meshCount: commands.length,
    triangles: commands.reduce((sum, command) => sum + command.indices.length / 3, 0),
    auditPassed: audit.passed === true,
    inspection,
    glbBytes: glb.length,
    savedModelId: saved.modelId
  };
  await page.close();
};
const viewSet = [
  ["01-left-profile", Math.PI / 2, Math.PI / 2, .62, {x:0,y:.01,z:0}],
  ["02-right-profile", -Math.PI / 2, Math.PI / 2, .62, {x:0,y:.01,z:0}],
  ["03-front", 0, Math.PI / 2, .62, {x:0,y:.01,z:0}],
  ["04-rear", Math.PI, Math.PI / 2, .62, {x:0,y:.01,z:0}],
  ["05-top", -Math.PI / 2, .22, .66, {x:0,y:.01,z:0}],
  ["06-bottom", -Math.PI / 2, Math.PI - .22, .66, {x:0,y:.01,z:0}],
  ["07-front-quarter", -.72, 1.18, .64, {x:0,y:.01,z:0}],
  ["08-rear-quarter", 2.42, 1.18, .64, {x:0,y:.01,z:0}],
  ["09-left-top", 1.05, .72, .68, {x:0,y:.01,z:0}],
  ["10-right-top", -1.05, .72, .68, {x:0,y:.01,z:0}],
  ["11-receiver-close", -.85, 1.25, .28, {x:-.025,y:.07,z:0}],
  ["12-grip-close", -.45, 1.28, .27, {x:-.055,y:-.055,z:0}],
  ["13-magazine-close", -.90, 1.24, .28, {x:.026,y:-.055,z:0}],
  ["14-front-shroud-close", -.72, 1.20, .27, {x:.145,y:.07,z:0}]
];
try {
  await mkdir(evidence, { recursive: true });
  const page = await openFreshPage();
  await run(page, { op: "PROJECT.CREATE", modelId: ids.world, name: TEC9_CLASSIC_NAME + " · World" });
  report.referenceWorkflow = await prepareTec9References(page);
  for (const command of commands) await run(page, command);
  const audit = await run(page, { op: "AUDIT.GEOMETRY", target: "all" });
  if (audit.passed !== true) throw new Error("World model geometry audit failed: " + JSON.stringify(audit));
  const silhouetteCheck = await run(page, { op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  report.worldSilhouetteCheck = silhouetteCheck;
  const worldDiagnostic = await page.evaluate(() => document.getElementById("mfgSilhouetteDiagnostic")?.toDataURL("image/png") || null);
  if (worldDiagnostic) await writeFile(path.join(evidence, "00-world-silhouette-diagnostic.png"), Buffer.from(worldDiagnostic.split(",")[1], "base64"));
  const inspection = await run(page, { op: "MODEL.INSPECT" });
  report.worldAudit = audit;
  report.worldInspection = inspection;
  for (const [name, alpha, beta, radius, target] of viewSet) {
    await run(page, { op: "VIEW.SET_CAMERA", alpha, beta, radius, target });
    await page.waitForTimeout(900);
    const file = path.join(evidence, name + ".png");
    await page.locator("#view").screenshot({ path: file });
    report.views.push({ name, file: "docs/evidence/tec9-classic/" + name + ".png", captured: true });
  }
  const saved = await run(page, { op: "PROJECT.SAVE" });
  const worldGlb = Buffer.from(saved.glb?.base64 || "", "base64");
  if (worldGlb.subarray(0, 4).toString() !== "glTF") throw new Error("World project save did not return GLB");
  const now = new Date().toISOString();
  const writeProject = async (id, name, kind, glb) => {
    const dir = path.join(projects, id);
    await mkdir(path.join(dir, "versions"), { recursive: true });
    const metadata = {
      schema: "solo.worldforge.shared-project/v1", id, name, modelId: id,
      version: 1, createdAt: now, updatedAt: now, asset: "model.glb",
      metadata: {
        modelName: name, modelId: id, meshCount: commands.length,
        authoringPackage: TEC9_CLASSIC_ID, geometryChangedOnlyThroughTypedCommands: true,
        visualAcceptance: "pending-independent-review",
        materialMaps: "PBR material values authored; baked texture maps not claimed",
        projectKind: kind,
        ...(kind === "viewmodel" ? { runtimeTransform: { position: [0.16,-0.27,0.68], rotation: [0,Math.PI/2,0], scale: 1.3 } } : {})
      }
    };
    for (const [file, body] of [
      ["model.glb", glb], ["versions/v0001.glb", glb],
      ["metadata.json", JSON.stringify(metadata, null, 2) + "\n"],
      ["versions/v0001.json", JSON.stringify(metadata, null, 2) + "\n"]
    ]) await writeFile(path.join(dir, file), body);
    if (kind === "viewmodel") await writeFile(path.join(dir, "manifest.json"), JSON.stringify({
      version: 1, weapons: [{ id: "tec9-classic", file: "model.glb",
        transform: { position: [0.16,-0.27,0.68], rotation: [0,Math.PI/2,0], scale: 1.3 } }]
    }, null, 2) + "\n");
  };
  await writeProject(ids.world, TEC9_CLASSIC_NAME + " · World", "world", worldGlb);
  report.projects.world = { id: ids.world, meshCount: commands.length, triangles: commands.reduce((sum,c)=>sum+c.indices.length/3,0), auditPassed: true, inspection, glbBytes: worldGlb.length, savedModelId: saved.modelId };

  const viewPage = await openFreshPage();
  await run(viewPage, { op: "PROJECT.CREATE", modelId: ids.viewmodel, name: TEC9_CLASSIC_NAME + " · Viewmodel" });
  report.viewmodelReferenceWorkflow = await prepareTec9References(viewPage);
  for (const command of commands) await run(viewPage, command);
  const viewAudit = await run(viewPage, { op: "AUDIT.GEOMETRY", target: "all" });
  if (viewAudit.passed !== true) throw new Error("Viewmodel geometry audit failed: " + JSON.stringify(viewAudit));
  const viewBaselineSilhouetteCheck = await run(viewPage, { op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  report.viewmodelBaselineSilhouetteCheck = viewBaselineSilhouetteCheck;
  const viewDiagnostic = await viewPage.evaluate(() => document.getElementById("mfgSilhouetteDiagnostic")?.toDataURL("image/png") || null);
  if (viewDiagnostic) await writeFile(path.join(evidence, "00-viewmodel-silhouette-diagnostic.png"), Buffer.from(viewDiagnostic.split(",")[1], "base64"));

  // Follow the MFG critic's required next step through the typed command bridge.
  // This is a controlled +Y experiment on the lower receiver/trigger assembly only.
  const deformationTargets = ["Lower frame · polymer shell", "Lower frame · trigger guard loop", "Lower frame · static trigger accent"];
  report.viewmodelDeformationCommands = [];
  for (const target of deformationTargets) {
    const result = await run(viewPage, {
      op: "GEOMETRY.DEFORM", target, space: "local", deformMode: "translate",
      region: { shape: "box", min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } },
      vector: { x: 0, y: 0.01, z: 0 }, falloff: 0
    });
    const applied = await run(viewPage, { op: "GEOMETRY.STACK.APPLY" });
    report.viewmodelDeformationCommands.push({ target, result, applied });
  }
  const triggerGuardScale = await run(viewPage, {
    op: "GEOMETRY.DEFORM", target: "Lower frame · trigger guard loop", space: "local", deformMode: "scale",
    region: { shape: "box", min: { x: 0.02, y: -0.05, z: -0.05 }, max: { x: 0.10, y: 0.02, z: -0.03 } },
    vector: { x: 0.75, y: 0.70, z: 1 }, falloff: 0
  });
  const triggerGuardScaleApplied = await run(viewPage, { op: "GEOMETRY.STACK.APPLY" });
  report.viewmodelTriggerGuardScale = { result: triggerGuardScale, applied: triggerGuardScaleApplied };
  const viewAuditAfterDeform = await run(viewPage, { op: "AUDIT.GEOMETRY", target: "all" });
  if (viewAuditAfterDeform.passed !== true) throw new Error("Viewmodel geometry audit failed after typed deformation: " + JSON.stringify(viewAuditAfterDeform));
  report.viewmodelAuditAfterDeform = viewAuditAfterDeform;
  const viewSilhouetteCheck = await run(viewPage, { op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  report.viewmodelSilhouetteCheck = viewSilhouetteCheck;
  const viewDeformedDiagnostic = await viewPage.evaluate(() => document.getElementById("mfgSilhouetteDiagnostic")?.toDataURL("image/png") || null);
  if (viewDeformedDiagnostic) await writeFile(path.join(evidence, "01-viewmodel-deformed-silhouette-diagnostic.png"), Buffer.from(viewDeformedDiagnostic.split(",")[1], "base64"));
  const viewInspection = await run(viewPage, { op: "MODEL.INSPECT" });
  const viewSaved = await run(viewPage, { op: "PROJECT.SAVE" });
  const viewGlb = Buffer.from(viewSaved.glb?.base64 || "", "base64");
  if (viewGlb.subarray(0, 4).toString() !== "glTF") throw new Error("Viewmodel project save did not return GLB");
  await writeProject(ids.viewmodel, TEC9_CLASSIC_NAME + " · Viewmodel", "viewmodel", viewGlb);
  report.projects.viewmodel = { id: ids.viewmodel, meshCount: commands.length, triangles: commands.reduce((sum,c)=>sum+c.indices.length/3,0), auditPassed: true, inspection: viewInspection, glbBytes: viewGlb.length, savedModelId: viewSaved.modelId };

  const indexFile = path.join(projects, "index.json");
  const index = JSON.parse(await readFile(indexFile, "utf8"));
  const additions = [
    { id: ids.viewmodel, name: TEC9_CLASSIC_NAME + " · Viewmodel", modelId: ids.viewmodel, version: 1, updatedAt: now, asset: "./" + ids.viewmodel + "/model.glb" },
    { id: ids.world, name: TEC9_CLASSIC_NAME + " · World", modelId: ids.world, version: 1, updatedAt: now, asset: "./" + ids.world + "/model.glb" }
  ];
  index.projects = [...additions, ...index.projects.filter(project => !Object.values(ids).includes(project.id))];
  index.hiddenProjects = (index.hiddenProjects || []).filter(id => !Object.values(ids).includes(id));
  await writeFile(indexFile, JSON.stringify(index, null, 2) + "\n");

  // 4×4 visual contact sheet from the actual Modeler screenshots.
  const tiles = await Promise.all(report.views.map(async item => {
    const data = (await readFile(path.resolve(item.file))).toString("base64");
    return '<figure><img src="data:image/png;base64,' + data + '"><figcaption>' + item.name + '</figcaption></figure>';
  }));
  const contact = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await contact.setContent('<html><style>body{margin:0;background:#111827;color:#fff;font:12px sans-serif}main{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px}figure{margin:0;background:#1f2937;border:1px solid #475569}img{width:100%;height:245px;object-fit:contain;display:block}figcaption{padding:5px;text-align:center}</style><main>' + tiles.join("") + '</main></html>');
  await contact.screenshot({ path: path.join(evidence, "15-contact-sheet-4x4.png"), fullPage: true });
  await contact.close();

  // Reopen both saved projects through the public shared-project path and test orbit input.
  for (const [kind, id] of Object.entries(ids)) {
    const phone = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    phone.on("pageerror", error => report.pageErrors.push(error.message));
    await phone.route("https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**", async route => {
      const rel = new URL(route.request().url()).pathname.split("/main/")[1];
      try { await route.fulfill({ body: await readFile(path.join(root, decodeURIComponent(rel))), headers: { "access-control-allow-origin": "*" } }); }
      catch { await route.fulfill({ status: 404 }); }
    });
    await phone.goto(base, { waitUntil: "domcontentloaded" });
    await waitReady(phone);
    const opened = await run(phone, { op: "PROJECT.OPEN_SHARED", projectId: id, version: "latest" });
    const inspect = await run(phone, { op: "MODEL.INSPECT" });
    await run(phone, { op: "VIEW.SET_CAMERA", alpha: -.9, beta: 1.2, radius: .64, target: {x:0,y:.01,z:0} });
    const canvas = phone.locator("canvas:visible").first();
    await canvas.waitFor({ state: "visible", timeout: 45000 });
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error(kind + " reopen has no visible model canvas");
    await phone.mouse.move(bounds.x + bounds.width * .55, bounds.y + bounds.height * .5);
    await phone.mouse.down();
    await phone.mouse.move(bounds.x + bounds.width * .72, bounds.y + bounds.height * .54, { steps: 8 });
    await phone.mouse.up();
    await phone.waitForTimeout(1200);
    await phone.screenshot({ path: path.join(evidence, "reopen-" + kind + "-orbit.png") });
    report.projects[kind].reopen = { opened: opened.ok === true, readOnly: opened.readOnly, inspection: inspect, orbitInput: true };
    await phone.close();
  }
  report.pageErrors = [...new Set(report.pageErrors)];
  if (report.pageErrors.length) throw new Error("Browser page errors: " + report.pageErrors.join(" | "));
  report.complete = report.views.length === 14 && report.worldSilhouetteCheck?.passed === true && report.viewmodelSilhouetteCheck?.passed === true &&
    Object.values(report.projects).every(project => project.auditPassed && project.reopen?.opened && project.reopen?.orbitInput) &&
    report.projects.world.glbBytes > 0 && report.projects.viewmodel.glbBytes > 0;
  if (!report.complete) throw new Error("Final authoring acceptance incomplete");
} catch (error) {
  report.failures.push(error.stack || String(error));
} finally {
  await writeFile(path.join(evidence, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
if (!report.complete) process.exit(1);
