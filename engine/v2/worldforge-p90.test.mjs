import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {P90_MODEL_ID, P90_COMPONENTS, auditP90Manifest} from "./worldforge-p90.mjs";

const source = readFileSync(new URL("./worldforge-p90.mjs", import.meta.url), "utf8");
const html = readFileSync(new URL("./worldforge-reference.html", import.meta.url), "utf8");

test("P90 is a versioned non-functional exterior game prop with explicit scope", () => {
  const report = auditP90Manifest();
  assert.equal(P90_MODEL_ID, "solo-p90-exterior-r1");
  assert.equal(report.visualOnly, true);
  assert.match(report.reference, /fnamerica\.com/);
  assert.ok(P90_COMPONENTS.length >= 10);
  assert.ok(report.limitations.some(item => /not a mechanical or manufacturing model/.test(item)));
  assert.equal(report.pipeline.lowPoly, "not-yet-authored");
  assert.equal(report.pipeline.bake, "not-yet-baked");
  assert.equal(report.pipeline.renderExport, "pending-qa");
});

test("P90 generator authors continuous swept hard-surface meshes and UV0 coordinates", () => {
  assert.match(source, /const sweep\s*=\s*\(/);
  assert.match(source, /VertexBuffer\.UVKind|uvs\.push/);
  assert.match(source, /new B\.PBRMaterial/);
  assert.match(source, /visualOnly:\s*true/);
  assert.match(source, /notFunctional:\s*true/);
  assert.match(source, /non-functional exterior game prop/i);
});

test("blue modeler exposes P90 as a native model and runs MFG evidence gates before final acceptance", () => {
  assert.match(html, /import \{createP90Model\} from "\.\/worldforge-p90\.mjs/);
  assert.match(html, /data-model="p90"/);
  assert.ok(html.includes("worldforge-mfg-live-modifiers.mjs"));
  for (const control of ['mfgGeometryTarget','mfgLiveModifierType','mfgLiveLevels','mfgLiveOffset','mfgAddLiveModifier','mfgLiveModifierStack','mfgRefreshLiveModifierSource','mfgApplyLiveModifierStack','mfgDiscardLiveModifierStack','mfgInspectTopology']) assert.ok(html.includes('id="'+control+'"'), 'MFG control missing: '+control);
  assert.match(html, /createP90Model\(B,scene\)/);
  assert.match(html, /registry\.register\('audit_mfg_pipeline'/);
  for (const tool of ['select_mfg_method','verify_mfg_references','verify_mfg_blockout','verify_mfg_high_poly','create_mfg_low_poly','inspect_mfg_topology','validate_mfg_uv','bake_mfg_textures','inspect_mfg_pbr','create_mfg_geometry_variant','clear_mfg_geometry_variants']) {
    assert.ok(html.includes("registry.register('"+tool+"'"), 'Production Agent MFG tool missing: '+tool);
  }
  assert.match(html, /MFG WORKFLOW BLOCKED/);
  assert.match(html, /mfgCreateLowPoly/);
  assert.match(html, /createMfgLowPolyVariant/);
  assert.match(html, /inspectMfgUV/);

  assert.match(html, /bake\.normalMap===true/);
  assert.match(html, /bake\.aoMap===true/);
  assert.ok(html.includes("maps?.includes('normal')"));
  assert.match(html, /captureMfgSnapshot/);
  assert.match(html, /audit_mfg_final/);
  assert.ok(html.includes("snapshot.geometryHash===activeMfgEvidence.blockoutSnapshot.geometryHash"));
});
