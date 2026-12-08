import test from "node:test";
import assert from "node:assert/strict";
import { buildCatFigurineGeometry } from "./worldforge-cat-figurine.mjs";
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs";

function signedVolume(geometry) {
  const p = geometry.positions, ix = geometry.indices;
  let volume = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    volume += p[a] * (p[b+1]*p[c+2]-p[b+2]*p[c+1])
      + p[a+1] * (p[b+2]*p[c]-p[b]*p[c+2])
      + p[a+2] * (p[b]*p[c+1]-p[b+1]*p[c]);
  }
  return volume / 6;
}

test("offline cat figurine is composed of authored indexed meshes, not primitive placeholders", () => {
  const parts = buildCatFigurineGeometry();
  assert.ok(parts.length >= 25, "expected independently editable anatomical and pedestal components");
  assert.ok(parts.some(part => part.role === "organic-torso"));
  assert.ok(parts.some(part => part.role === "organic-head"));
  assert.ok(parts.some(part => part.role === "tail"));
  assert.ok(parts.some(part => part.role === "front-paw"));
  assert.ok(parts.some(part => part.role === "pedestal-deck"));
  for (const part of parts) {
    assert.ok(part.geometry.positions.length > 0, part.name + " has no vertices");
    assert.ok(part.geometry.indices.length > 0, part.name + " has no triangles");
    assert.ok(part.geometry.triangleCount > 0, part.name + " has no triangle count");
  }
});

test("every offline cat component passes finite/index/degenerate and closed-edge topology checks", () => {
  for (const part of buildCatFigurineGeometry()) {
    const audit = inspectTriangleGeometry(part.geometry.positions, part.geometry.indices, { expectedClosed: true });
    assert.equal(audit.valid, true, part.name + ": " + audit.warnings.join(", "));
    assert.equal(audit.closed, true, part.name + ": " + audit.warnings.join(", "));
    assert.equal(audit.boundaryEdges, 0, part.name + " has open boundaries");
    assert.equal(audit.nonManifoldEdges, 0, part.name + " has non-manifold edges");
    assert.ok(signedVolume(part.geometry) > 1e-10, part.name + " has inverted face winding or a missing cap");
  }
});

test("offline cat stays within the 40K mobile triangle budget and has a base pivot convention", () => {
  const parts = buildCatFigurineGeometry();
  const triangles = parts.reduce((sum, part) => sum + part.geometry.triangleCount, 0);
  assert.ok(triangles > 5000, "model must contain substantive authored geometry");
  assert.ok(triangles <= 40000, "model exceeds the 40K triangle target: " + triangles);
  assert.ok(parts.filter(part => part.role.startsWith("pedestal-")).length >= 3);
});
