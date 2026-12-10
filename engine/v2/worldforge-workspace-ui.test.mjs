import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const htmlPath = resolve("engine/v2/worldforge-reference.html");
const html = readFileSync(htmlPath, "utf8");

test("blue modeler exposes persistent project save, reopen and direct control", () => {
  assert.match(html, /worldforge-project-store\.mjs/);
  for (const id of ["worldForgeSaveProject","worldForgeProjectSelect","worldForgeOpenProject","worldForgeDeleteProject"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /window\.__WORLDFORGE_WORKSPACE__/);
  for (const method of ["ensureRoot()","createBlockoutPrimitive(type,params={})","createMeshFromGeometry({name=","setTransform(id,transform={})","removeMesh(id)","inspect()","selectMesh(id)","addModifier(type,params={})","updateModifier(id,patch)","applyModifierStack()","discardModifierStack()","saveProject:saveWorldForgeProject","openProject:openWorldForgeProject"]) {
    assert.ok(html.includes(method), "missing workspace method: " + method);
  }
  assert.match(html, /liveModifiers:stack\?\.modifiers\|\|\[\]/);
  assert.match(html, /normalizeTec9OpaqueMaterials\(projectId\)/);
  assert.match(html, /const geometryRepair=repairWorldForgeGeometry\(B,meshes\)/);
  assert.match(html, /worldForgeGeometryRepair:geometryRepair/);
  assert.match(html, /worldForgeWorkspaceInternal\.importGLBBase64\(btoa\(binary\),metadata\.name\|\|id,metadata\.metadata\|\|metadata\)/);
  assert.match(html, /if\(transparent\.length\)throw new Error\("TEC-9 R4 не прошла проверку непрозрачности в редакторе:/);
  assert.match(html, /createIndexedDbWorldForgeProjectStore/);
});

test("blue modeler browser module script parses as JavaScript", () => {
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "WorldForge module script not found");
  const dir = mkdtempSync(join(tmpdir(), "worldforge-ui-"));
  const file = join(dir, "worldforge-reference.mjs");
  try {
    writeFileSync(file, match[1], "utf8");
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout || "module syntax check failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("material editing controls remain connected and texture PNG is sent to GitHub without a local download", () => {
  for (const id of ["modelMaterialLayerSelect","addModelMaterialLayer","modelPaintTarget","toggleModelPaint","undoModelPaint","exportModelTexture","bakeModelUvAtlas","restoreModelUvAtlas","mfgGeometryTarget","mfgAddLiveModifier","mfgApplyLiveModifierStack"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /function sendWorldForgePngToGithub\(dataUrl,prefix\)/);
  assert.match(html, /sendWorldForgePngToGithub\(exportTextureDataUrl\(currentModelTexture\),'worldforge-texture'\)/);
  assert.doesNotMatch(html, /a\.download='worldforge-material-/);
});

test("shared project catalog requests have a bounded timeout and cannot leave startup loading forever", () => {
  assert.match(html, /async function fetchWorldForgeCatalogJson\(url,label,timeoutMs=12000\)/);
  assert.match(html, /new AbortController\(\),timer=setTimeout\(\(\)=>controller\.abort\(\),timeoutMs\)/);
  assert.match(html, /fetchWorldForgeCatalogJson\(WORLDFORGE_SHARED_PROJECTS_BASE\+"index\.json\?refresh="/);
  assert.match(html, /Каталог будет доступен после восстановления связи с GitHub/);
});

test("WorldForge bridge dependency is present and its blueprint contract is importable", async () => {
  const bridge = await import("./worldforge-bridge.mjs");
  const contract = await import("./poison-river-blueprint-contract.mjs");
  assert.equal(typeof bridge.publishGeneratedAsset, "function");
  assert.equal(typeof contract.validatePoisonRiverBlueprint, "function");
  assert.equal(typeof contract.validateStoredPoisonRiverBlueprint, "function");
  assert.deepEqual(contract.validatePoisonRiverBlueprint({ mapId: "ordinary-map" }, null), {
    required: false, valid: true, reason: null
  });
  assert.equal(contract.validatePoisonRiverBlueprint({ mapId: "poison-river" }, null).reason, "user-blueprint-required");
});

test("canonical entry preserves the approved WorldForge V1.0 compact etalon", () => {
  const entry = readFileSync(resolve("index.html"), "utf8");
  assert.match(entry, /view=picker&amp;wfui=1\.0|view=picker&wfui=1\.0/);
  assert.match(html, /const canonicalUi='1\.0'/);
  assert.match(html, /params\.set\([\'"]view[\'"],[\'"]picker[\'"]\)/);
  assert.match(html, /classList\.add\(view==='picker'\?'picker-only':'editor-mode'\)/);
  assert.match(html, /setDrawerOpen\(false\)/);
  assert.match(html, /WORLD FORGE VIEWER · V1\.0 · ЭТАЛОН/);
  for (const id of ["viewerProjectSelect","openPen","cameraFrameShift","fullscreenBtn","spinModelBtn","fillLightBtn","backgroundMode","inspectionPanel","inspectionPrev","inspectionNext","inspectionTour"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(html, /WORLD FORGE EDITOR · V1\.1/);
});
