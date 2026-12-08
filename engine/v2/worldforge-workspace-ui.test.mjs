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
