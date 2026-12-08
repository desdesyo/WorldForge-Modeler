import test from "node:test";
import assert from "node:assert/strict";
import { buildCrownCapCrimpGeometry, TARRHUN_OPTICAL_PROFILE } from "./worldforge-tarrhun-bottle.mjs";

test("crown cap uses a continuous 32-flute formed skirt with bounded relief", () => {
  const g = buildCrownCapCrimpGeometry();
  assert.equal(g.fluteCount, 32);
  assert.equal(g.radialSegments, 128);
  assert.equal(g.levelCount, 5);
  assert.equal(g.positions.length, g.radialSegments * g.levelCount * 3);
  assert.equal(g.indices.length, g.radialSegments * (g.levelCount - 1) * 6);
  assert.ok(g.positions.every(Number.isFinite));
  const radii = [];
  const ringOffset = 2 * g.radialSegments * 3;
  for (let i = 0; i < g.radialSegments; i++) {
    const k = ringOffset + i * 3;
    radii.push(Math.hypot(g.positions[k], g.positions[k + 2]));
  }
  assert.ok(Math.max(...radii) - Math.min(...radii) > .006, "pressed folds must have real radial relief");
  assert.ok(Math.max(...radii) < .171, "cap skirt must stay within the bottle mouth envelope");
});

test("tarrhun liquid keeps a stable green albedo without extra liquid refraction", () => {
  assert.equal(TARRHUN_OPTICAL_PROFILE.liquidAlpha, .96);
  assert.equal(TARRHUN_OPTICAL_PROFILE.liquidRefraction, false);
  assert.equal(TARRHUN_OPTICAL_PROFILE.liquidRoughness, .16);
  assert.equal(TARRHUN_OPTICAL_PROFILE.liquidColor, "#16812d");
  assert.equal(TARRHUN_OPTICAL_PROFILE.liquidEnvironmentIntensity, .42);
  assert.equal(TARRHUN_OPTICAL_PROFILE.innerGlassAlpha, .18);
  assert.equal(TARRHUN_OPTICAL_PROFILE.innerGlassColor, "#8fb89a");
  assert.equal(TARRHUN_OPTICAL_PROFILE.innerGlassEnvironmentIntensity, .55);
  assert.equal(TARRHUN_OPTICAL_PROFILE.labelTextureWidth, 2048);
  assert.equal(TARRHUN_OPTICAL_PROFILE.labelPanelCount, 4);
  assert.equal(TARRHUN_OPTICAL_PROFILE.glassRefractionIntensity, .12);
});
