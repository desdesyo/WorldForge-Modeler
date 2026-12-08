import { createServer } from "node:http";
import { readFile, writeFile, mkdir, copyFile, access, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const repository = process.env.GITHUB_REPOSITORY || "desdesyo/WorldForge-Modeler";
const projectId = "tec9-r4-authored-independent-v2";
const projectDir = path.resolve("engine/v2/generated/worldforge-projects", projectId);
const automationDir = path.join(projectDir, "automation");
const checkpointFile = path.join(automationDir, "checkpoint.json");
const lowPolyFile = path.join(automationDir, "low-poly.glb");
const artifactDir = path.resolve("artifacts/tec9-reference-copy");
const metadataFile = path.join(projectDir, "metadata.json");
const indexFile = path.resolve("engine/v2/generated/worldforge-projects/index.json");
const port = 4173;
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
    res.writeHead(200, { "Content-Type": mime.get(path.extname(file)) || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});
await new Promise(resolve => server.listen(port, "127.0.0.1", resolve));

let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const url = `http://127.0.0.1:${port}/engine/v2/worldforge-reference.html?editProject=${encodeURIComponent(projectId)}`;
  console.log("Opening the existing published TEC-9 R4 project in the WorldForge editor:", url);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => !!window.__WORLDFORGE_WORKSPACE__?.activeModel?.id, null, { timeout: 150000 });
  const active = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel);
  if (active.id !== projectId) throw new Error(`Wrong model opened: ${active.id}`);
  if (!await page.evaluate(() => !!window.worldForgeCommandCenter?.execute)) throw new Error("Existing WorldForge command center is unavailable.");

  if (existsSync(checkpointFile)) {
    const checkpoint = JSON.parse(await readFile(checkpointFile, "utf8"));
    if (existsSync(lowPolyFile)) checkpoint.lowPolyBase64 = (await readFile(lowPolyFile)).toString("base64");
    const restored = await page.evaluate(async data => window.__WORLDFORGE_WORKSPACE__.restoreMfgCheckpoint(data), checkpoint);
    console.log("Restored MAIN checkpoint:", JSON.stringify(restored));
    const lowPolyBuffers = await page.evaluate(() => {
      const root = window.__WORLDFORGE_MFG_EVIDENCE__?.lowPoly?.root;
      const B = window.BABYLON;
      return (root?.getChildMeshes?.(false) || []).map(mesh => ({
        name: mesh.name,
        vertices: mesh.getTotalVertices?.() || 0,
        indices: mesh.getIndices?.()?.length ?? null,
        positions: mesh.getVerticesData?.(B.VertexBuffer.PositionKind)?.length ?? null,
        uv0: mesh.getVerticesData?.(B.VertexBuffer.UVKind)?.length ?? null,
        vertexKinds: mesh.getVerticesDataKinds?.() || []
      }));
    });
    console.log("Restored Low Poly vertex buffers:", JSON.stringify(lowPolyBuffers));
  }

  const profile = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.automationProfile);
  if (profile?.schema !== "solo.worldforge.automation/v1" || profile.projectId !== projectId || profile.sourceOfTruth !== "main") {
    throw new Error("The WorldForge modeler does not expose the pinned R4 MAIN automation contract.");
  }
  const before = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspectAutomation());
  console.log("Pinned WorldForge automation profile:", JSON.stringify(profile));
  console.log("Autopilot before:", JSON.stringify({ currentStage: before.currentStage, completed: before.completed, total: before.total, pendingChecks: before.pendingChecks?.map(x => x.id) }));
  if (process.env.WORLDFORGE_RUN_MODE === "tec9-reference-copy") {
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
        const workspace = window.__WORLDFORGE_WORKSPACE__;
        const glb = await workspace.exportGLBBase64();
        const checkpoint = await workspace.exportMfgCheckpoint();
        return { glb, checkpoint, metadata: workspace.getRemoteStateMetadata() };
      });
      if (model.checkpoint.modelId !== profile.projectId || !model.glb?.base64) throw new Error("Checkpoint export does not match the modeler-pinned R4 project.");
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
} catch (error) {
  console.error(error?.stack || error);
  await writeSummary({ status: "failed", error: error?.message || String(error), pageErrors: [] }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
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
  const coordinateFrame = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.getRemoteStateMetadata().commandManifest.coordinateFrame);
  const axisValue = (point, descriptor) => (descriptor.startsWith("-") ? -1 : 1) * point[descriptor.slice(1).toLowerCase()];
  const worldToModel = point => ({ x: axisValue(point, coordinateFrame.right), y: axisValue(point, coordinateFrame.up), z: axisValue(point, coordinateFrame.forward) });
  const worldBoundsToModel = bounds => {
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) corners.push(worldToModel({ x, y, z }));
    return { min: { x: Math.min(...corners.map(p => p.x)), y: Math.min(...corners.map(p => p.y)), z: Math.min(...corners.map(p => p.z)) }, max: { x: Math.max(...corners.map(p => p.x)), y: Math.max(...corners.map(p => p.y)), z: Math.max(...corners.map(p => p.z)) } };
  };
  const componentMap = new Map((inventoryBefore.components || []).map(component => [component.semantic?.id, component]));
  const baseline = await execute({ op: "REFERENCE.SILHOUETTE.CHECK", scope: "blockout" });
  if (!Number.isFinite(baseline.minIoU)) throw new Error("Baseline reference silhouette check did not produce an IoU score.");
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
    { target: "tec9.magazine", vector: { x: .78, y: .86, z: .96 }, pivot: { x: -.0695, y: .028, z: 0 }, bevel: .003 },
    { target: "tec9.magazine-floorplate", vector: { x: .78, y: .92, z: .96 }, pivot: { x: -.052, y: -.337, z: 0 }, bevel: .002 },
    { target: "tec9.magazine-ribs", vector: { x: .78, y: .86, z: .48 }, pivot: { x: -.064, y: -.043, z: 0 } },
    { target: "tec9.grip", vector: { x: .72, y: .92, z: .92 }, pivot: { x: .035, y: .06, z: 0 }, bevel: .004 },
    { target: "tec9.grip-panels", vector: { x: .72, y: .92, z: .90 }, pivot: { x: .035, y: .06, z: 0 }, bevel: .002 },
    { target: "tec9.grip-ribs", vector: { x: .72, y: .92, z: .55 }, pivot: { x: .035, y: .06, z: 0 } },
    { target: "tec9.receiver", vector: { x: 1, y: .90, z: .95 }, pivot: { x: -.0115, y: .113, z: 0 }, bevel: .006 },
    { target: "tec9.side-panels", vector: { x: .86, y: .72, z: .90 }, pivot: { x: -.008, y: .112, z: 0 }, bevel: .002 },
    { target: "tec9.receiver-insets", vector: { x: .68, y: .70, z: .90 }, pivot: { x: .018, y: .112, z: 0 }, bevel: .0015 },
    { target: "tec9.lower", vector: { x: .98, y: .90, z: .95 }, pivot: { x: .0085, y: .062, z: 0 }, bevel: .005 },
    { target: "tec9.receiver-cap", vector: { x: 1.15, y: .85, z: .90 }, pivot: { x: .151, y: .109, z: 0 }, bevel: .004 },
    { target: "tec9.shroud", vector: { x: 1.04, y: .86, z: .90 }, pivot: { x: -.2185, y: .112, z: 0 }, bevel: .008 },
    { target: "tec9.shroud-panels", vector: { x: .96, y: .72, z: .90 }, pivot: { x: -.218, y: .112, z: 0 }, bevel: .002 },
    { target: "tec9.shroud-vents", vector: { x: .98, y: .30, z: .80 }, pivot: { x: -.218, y: .112, z: 0 } },
    { target: "tec9.muzzle", vector: { x: 1.50, y: .85, z: .85 }, pivot: { x: -.292, y: .111, z: 0 }, bevel: .003 },
    { target: "tec9.sight-rail", vector: { x: .95, y: .75, z: .90 }, pivot: { x: -.0055, y: .1635, z: 0 }, bevel: .0015 },
    { target: "tec9.rail-ribs", vector: { x: .95, y: .60, z: .90 }, pivot: { x: -.005, y: .174, z: 0 } },
    { target: "tec9.front-sight", vector: { x: .90, y: .75, z: .85 }, pivot: { x: -.122, y: .173, z: 0 }, bevel: .001 },
    { target: "tec9.rear-sight", vector: { x: .90, y: .75, z: .85 }, pivot: { x: .121, y: .169, z: 0 }, bevel: .001 },
    { target: "tec9.fasteners", vector: { x: .75, y: .80, z: .75 }, pivot: { x: 0, y: .112, z: 0 }, bevel: .001 }
  ];

  const applied = [], bevelWarnings = [];
  for (const operation of operations) {
    const component = componentMap.get(operation.target);
    if (!component?.worldBounds) throw new Error("Reference-copy target is missing from component inventory: " + operation.target);
    const modelBounds = worldBoundsToModel(component.worldBounds), min = modelBounds.min, max = modelBounds.max, pad = .001;
    const region = { shape: "box", min: { x: min.x - pad, y: min.y - pad, z: min.z - pad }, max: { x: max.x + pad, y: max.y + pad, z: max.z + pad } };
    const deform = await execute({ op: "GEOMETRY.DEFORM", target: operation.target, space: "model", deformMode: "scale", region, vector: operation.vector, pivot: worldToModel(operation.pivot), falloff: 0 });
    let bevel = null;
    if (operation.bevel) {
      try { bevel = await execute({ op: "GEOMETRY.BEVEL", target: operation.target, width: operation.bevel }); }
      catch (error) { bevelWarnings.push({ target: operation.target, error: error.message }); }
    }
    const appliedStack = await execute({ op: "GEOMETRY.STACK.APPLY" });
    applied.push({ target: operation.target, vector: operation.vector, pivot: operation.pivot, bevel: operation.bevel || null, deform, bevelApplied: !!bevel, appliedStack });
  }

  const inventoryAfterLocal = await execute({ op: "INSPECT.COMPONENT", target: "all" });
  const localBounds = inventoryAfterLocal.components.reduce((acc, component) => {
    const b = component.worldBounds; if (!b) return acc;
    for (const axis of ["x", "y", "z"]) { acc.min[axis] = Math.min(acc.min[axis], b.min[axis]); acc.max[axis] = Math.max(acc.max[axis], b.max[axis]); }
    return acc;
  }, { min: { x: Infinity, y: Infinity, z: Infinity }, max: { x: -Infinity, y: -Infinity, z: -Infinity } });
  const currentLength = localBounds.max.x - localBounds.min.x;
  const referenceLength = 330 / 1000;
  const referenceScale = referenceLength / currentLength;
  if (!Number.isFinite(referenceScale) || referenceScale < .4 || referenceScale > .9) throw new Error("Reference scale is outside the safe TEC-9 range: " + referenceScale);
  const modelPivot = { x: (localBounds.min.x + localBounds.max.x) / 2, y: (localBounds.min.y + localBounds.max.y) / 2, z: (localBounds.min.z + localBounds.max.z) / 2 };
  for (const component of inventoryAfterLocal.components) {
    const id = component.semantic?.id, b = component.worldBounds;
    if (!id || !b) continue;
    const pad = .001;
    const modelBounds = worldBoundsToModel(b);
    const region = { shape: "box", min: { x: modelBounds.min.x - pad, y: modelBounds.min.y - pad, z: modelBounds.min.z - pad }, max: { x: modelBounds.max.x + pad, y: modelBounds.max.y + pad, z: modelBounds.max.z + pad } };
    await execute({ op: "GEOMETRY.DEFORM", target: id, space: "model", deformMode: "scale", region, vector: { x: referenceScale, y: referenceScale, z: referenceScale }, pivot: worldToModel(modelPivot), falloff: 0 });
    await execute({ op: "GEOMETRY.STACK.APPLY" });
  }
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
  }, { referenceCopy: { schema: "solo.worldforge.tec9-reference-copy/v1", status: afterCheck.passed ? "silhouette-passed-awaiting-manual-review" : "draft", baselineMinIoU: baseline.minIoU, afterMinIoU: afterCheck.minIoU, improvement, referenceLengthMm: 330, referenceScale, finalLengthMm, threshold: afterCheck.threshold, operations: applied.map(item => ({ target: item.target, vector: item.vector, bevel: item.bevelApplied ? item.bevel : null })), bevelWarnings, createdAt: new Date().toISOString() } });
  if (!model.glb?.base64 || model.checkpoint.modelId !== projectId) throw new Error("Reference-copy export does not match protected R4 project.");
  const after = await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.inspectAutomation());
  const result = { completedStage: { action: "TEC9.REFERENCE.COPY" }, confirmation, analysis, alignment, baseline, afterCheck, improvement, referenceScale, finalLengthMm, geometryAudit, operations: applied, bevelWarnings };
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
      await writeFile(previousJson, JSON.stringify(previousMetadata, null, 2) + "\\n");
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
      mfgCheckpoint: { schemaVersion: 1, path: "automation/checkpoint.json", lowPolyAsset: model.checkpoint.lowPolyBase64 ? "automation/low-poly.glb" : null, savedAt: now, currentStage: after.currentStage, completed: after.completed, total: after.total }
    }
  };
  await writeFile(metadataFile, JSON.stringify(updatedMetadata, null, 2) + "\n");
  const versionGlb = path.join(projectDir, "versions", nextTag + ".glb");
  const versionJson = path.join(projectDir, "versions", nextTag + ".json");
  await copyFile(path.join(projectDir, "model.glb"), versionGlb);
  await copyFile(metadataFile, versionJson);
  const project = index.projects.find(item => item.id === projectId);
  if (!project) throw new Error("Protected TEC-9 R4 project is missing from MAIN index.");
  project.version = nextVersion;
  project.updatedAt = now;
  project.asset = "./" + projectId + "/model.glb";
  await writeFile(indexFile, JSON.stringify(index, null, 2) + "\n");
  await writeSummary({ status: "stage-saved", version: nextVersion, before, after, result, pageErrors });

  execFileSync("git", ["config", "user.name", "github-actions[bot]"]);
  execFileSync("git", ["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
  execFileSync("git", ["add", projectDir, indexFile]);
  execFileSync("git", ["commit", "-m", `WorldForge R4 checkpoint v${nextVersion}: ${after.currentStage}`]);
  execFileSync("git", ["push", "origin", "HEAD:main"]);
  console.log(`Saved R4 v${nextVersion} and checkpoint to MAIN. Stage: ${before.currentStage} → ${after.currentStage}.`);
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
    `- Project: ${projectId}`,
    `- Status: ${data.status}`,
    data.before ? `- Stage before: ${data.before.currentStage} (${data.before.completed}/${data.before.total})` : "",
    data.after ? `- Stage after: ${data.after.currentStage} (${data.after.completed}/${data.after.total})` : "",
    data.version ? `- MAIN version: v${data.version}` : "",
    data.error ? `- Error: ${data.error}` : "",
    data.result ? `- Verified action: ${data.result.completedStage?.action || "AUTOPILOT.RUN_CURRENT_STAGE"}` : "",
    data.pageErrors?.length ? `- Browser errors: ${data.pageErrors.join("; ")}` : "- Browser page errors: none observed",
    "",
    "The original R4 model, checkpoint, and derived low-poly artifact are preserved under their versioned history paths."
  ].filter(Boolean);
  if (summary) await writeFile(summary, lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}
