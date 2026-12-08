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

async function persistMainCheckpoint({ model, before, after, result, pageErrors }) {
  await mkdir(path.join(projectDir, "versions"), { recursive: true });
  await mkdir(automationDir, { recursive: true });
  const metadata = JSON.parse(await readFile(metadataFile, "utf8"));
  const index = JSON.parse(await readFile(indexFile, "utf8"));
  const currentVersion = Number(metadata.version) || 1;
  const previousTag = "v" + String(currentVersion).padStart(4, "0");
  const previousGlb = path.join(projectDir, "versions", previousTag + ".glb");
  const previousJson = path.join(projectDir, "versions", previousTag + ".json");
  if (!existsSync(previousGlb)) await copyFile(path.join(projectDir, "model.glb"), previousGlb);
  if (!existsSync(previousJson)) await copyFile(metadataFile, previousJson);

  const nextVersion = currentVersion + 1;
  const nextTag = "v" + String(nextVersion).padStart(4, "0");
  const now = new Date().toISOString();
  const checkpoint = { ...model.checkpoint, lowPolyBase64: undefined, savedAt: now, stageBefore: before.currentStage, stageAfter: after.currentStage, stageResult: result };
  await writeFile(checkpointFile, JSON.stringify(checkpoint, null, 2) + "\n");
  if (model.checkpoint.lowPolyBase64) {
    await writeFile(lowPolyFile, Buffer.from(model.checkpoint.lowPolyBase64, "base64"));
  } else if (existsSync(lowPolyFile)) {
    await access(lowPolyFile);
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
      mfgCheckpoint: { schemaVersion: 1, path: "automation/checkpoint.json", lowPolyAsset: "automation/low-poly.glb", savedAt: now, currentStage: after.currentStage, completed: after.completed, total: after.total }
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
    "TEC-9 R4 v24 is preserved in version history; the runner writes new versioned checkpoints only."
  ].filter(Boolean);
  if (summary) await writeFile(summary, lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}
