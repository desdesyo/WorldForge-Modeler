import test from "node:test";
import assert from "node:assert/strict";
import { commands, TEC9_MODEL_ID, TEC9_COMPONENTS, TEC9_MATERIALS, getTec9AuthoringManifest, getWorldForgeTypedCommands } from "../../scripts/tec9/commands.mjs";
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs";

test("fresh TEC-9 authoring manifest is visual-only and componentized", () => {
  const manifest = getTec9AuthoringManifest();
  assert.equal(TEC9_MODEL_ID, "solo-tec9-exterior-r2");
  assert.equal(manifest.visualOnly, true);
  assert.ok(manifest.componentCount >= 24);
  assert.ok(manifest.components.includes("TEC9 upper receiver shell"));
  assert.ok(manifest.components.includes("TEC9 forward magazine shell"));
  assert.ok(manifest.components.every(name => !/AK-74|ak74/i.test(name)));
  assert.ok(TEC9_COMPONENTS.length >= 20);
});

test("typed TEC-9 command adapter supplies full PBR material objects without changing legacy roles", () => {
  const typed = getWorldForgeTypedCommands();
  assert.equal(typed.length, commands.length);
  assert.ok(commands.every(command => typeof command.material === "string"));
  assert.ok(typed.every(command => command.material && typeof command.material === "object"));
  assert.ok(typed.every(command => typeof command.material.color === "string"));
  assert.ok(typed.every(command => Number.isFinite(command.material.metallic)));
  assert.ok(typed.every(command => Number.isFinite(command.material.roughness)));
  assert.ok(typed.every(command => Object.hasOwn(TEC9_MATERIALS, command.materialRole)));
});

test("every TEC-9 authored component is a closed, finite, opaque-ready shell", () => {
  assert.ok(commands.length >= 24);
  for (const command of commands) {
    assert.equal(command.op, "GEOMETRY.CREATE_MESH", command.name);
    assert.ok(Object.hasOwn(TEC9_MATERIALS, command.material), command.name + " material");
    assert.ok(command.positions.length >= 24, command.name + " positions");
    assert.ok(command.indices.length >= 36, command.name + " indices");
    assert.ok(command.positions.every(Number.isFinite), command.name + " finite positions");
    assert.ok(command.indices.every(i => Number.isInteger(i) && i >= 0 && i < command.positions.length / 3), command.name + " valid indices");
    const audit = inspectTriangleGeometry(command.positions, command.indices, {
      expectedClosed: true,
      detectSelfIntersections: true
    });
    assert.equal(audit.valid, true, command.name + ": " + audit.warnings.join("; "));
    assert.equal(audit.closed, true, command.name + " must be closed");
    assert.equal(audit.nonManifoldEdges, 0, command.name + " non-manifold edges");
    assert.equal(audit.duplicateTriangles, 0, command.name + " duplicate faces");
    assert.equal(audit.selfIntersectionAuditComplete, true, command.name + " complete intersection audit");
  }
});

test("TEC-9 exterior does not encode operating mechanisms or transparent material channels", () => {
  const names = commands.map(command => command.name).join(" ").toLowerCase();
  assert.doesNotMatch(names, /bolt|firing|feed|chamber|spring|sear|trigger mechanism|internal channel/);
  assert.ok(commands.every(command => !Object.hasOwn(TEC9_MATERIALS[command.material], "alpha")));
  assert.ok(commands.every(command => command.material !== "transparent"));
});
