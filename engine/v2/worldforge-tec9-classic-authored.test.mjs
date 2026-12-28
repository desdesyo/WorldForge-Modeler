import test from "node:test";
import assert from "node:assert/strict";
import { commands, manifest, materialsByRole, TEC9_CLASSIC_ID } from "../../scripts/tec9/classic-authored-commands.mjs";
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs";

test("fresh classic TEC-9 package is an independent visual-only authored asset", () => {
  assert.equal(TEC9_CLASSIC_ID, "tec9-classic-authored-20261229");
  assert.equal(manifest.visualOnly, true);
  assert.ok(commands.length >= 35, "expected a detailed component package, not a silhouette blockout");
  assert.equal(manifest.componentCount, commands.length);
  assert.ok(manifest.components.includes("Receiver · sculpted upper shell"));
  assert.ok(manifest.components.includes("Grip · curved polymer core"));
  assert.ok(manifest.components.includes("Magazine · straight exterior shell"));
  assert.equal(new Set(manifest.components).size, commands.length, "component names must be unique");
  assert.ok(manifest.components.every(name => !/AK-74|R[1-4]|old TEC-9/i.test(name)));
});

test("every component is a typed, finite, closed PBR mesh", () => {
  for (const command of commands) {
    assert.equal(command.op, "GEOMETRY.CREATE_MESH", command.name);
    assert.ok(command.positions.length >= 24, command.name + " positions");
    assert.ok(command.indices.length >= 36, command.name + " indices");
    assert.ok(command.positions.every(Number.isFinite), command.name + " finite positions");
    assert.ok(command.indices.every(i => Number.isInteger(i) && i >= 0 && i < command.positions.length / 3), command.name + " indices");
    assert.ok(command.material && typeof command.material === "object", command.name + " PBR material");
    assert.match(command.material.color, /^#[0-9a-f]{6}$/i, command.name + " albedo");
    assert.ok(Number.isFinite(command.material.metallic) && command.material.metallic >= 0 && command.material.metallic <= 1, command.name + " metallic");
    assert.ok(Number.isFinite(command.material.roughness) && command.material.roughness >= 0 && command.material.roughness <= 1, command.name + " roughness");
    const audit = inspectTriangleGeometry(command.positions, command.indices, { expectedClosed: true, detectSelfIntersections: true });
    assert.equal(audit.valid, true, command.name + ": " + audit.warnings.join("; "));
    assert.equal(audit.closed, true, command.name + " must be closed");
    assert.equal(audit.nonManifoldEdges, 0, command.name + " non-manifold edges");
    assert.equal(audit.duplicateTriangles, 0, command.name + " duplicate triangles");
    assert.equal(audit.selfIntersectionAuditComplete, true, command.name + " complete intersection audit");
  }
});

test("extended grip side panels are aligned to the grip core rather than detached under the receiver", () => {
  const core = commands.find(c => c.name === "Grip · curved polymer core");
  const panels = commands.filter(c => c.name.startsWith("Grip · fitted textured side panel "));
  assert.ok(core && panels.length === 2);
  const bounds = mesh => {
    const points = Array.from({ length: mesh.positions.length / 3 }, (_, i) =>
      [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]]);
    return [0,1,2].map(axis => [
      Math.min(...points.map(p => p[axis])),
      Math.max(...points.map(p => p[axis]))
    ]);
  };
  const coreBounds = bounds(core);
  for (const panel of panels) {
    const panelBounds = bounds(panel);
    assert.ok(panelBounds[0][0] >= coreBounds[0][0] - .015 && panelBounds[0][1] <= coreBounds[0][1] + .035,
      panel.name + " must overlap the grip's X silhouette");
    assert.ok(panelBounds[1][0] >= coreBounds[1][0] - .015 && panelBounds[1][1] <= coreBounds[1][1] + .015,
      panel.name + " must overlap the grip's Y silhouette");
  }
  assert.ok(coreBounds[1][0] < -.060 && coreBounds[1][0] > -.075, "the grip should end at the reference-aligned heel");
});

test("classic TEC-9 has balanced overall bounds and a controlled game-asset triangle budget", () => {
  const vertices = commands.flatMap(c => Array.from({ length: c.positions.length / 3 }, (_, i) => [
    c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2]
  ]));
  const min = [0,1,2].map(axis => Math.min(...vertices.map(p => p[axis])));
  const max = [0,1,2].map(axis => Math.max(...vertices.map(p => p[axis])));
  const size = max.map((v, i) => v - min[i]);
  assert.ok(size[0] > .30 && size[0] < .40, "length extent " + size[0]);
  assert.ok(size[1] > .20 && size[1] < .30, "height extent " + size[1]);
  assert.ok(size[2] > .08 && size[2] < .12, "width extent " + size[2]);
  const triangles = commands.reduce((sum, c) => sum + c.indices.length / 3, 0);
  assert.ok(triangles > 5000 && triangles < 35000, "triangle count " + triangles);
  assert.ok(Object.keys(materialsByRole).length >= 6);
});

test("the asset contains only static exterior components and makes no texture-bake claims", () => {
  const names = manifest.components.join(" ").toLowerCase();
  assert.doesNotMatch(names, /bolt|chamber|spring|sear|feed|firing|internal channel|operating mechanism/);
  assert.ok(manifest.limitations.some(item => item.includes("baked texture maps are not claimed")));
});
