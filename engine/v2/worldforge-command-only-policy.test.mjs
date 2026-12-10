import test from "node:test";
import assert from "node:assert/strict";
import { createCommandOnlyWorkspaceFacade, WORLD_FORGE_COMMAND_ONLY_POLICY } from "./worldforge-command-only-policy.mjs";

test("workspace direct geometry, import, save and scene access fail closed", async () => {
  const raw = {
    scene: { meshes: [] },
    execute: async request => ({ ok: true, request }),
    createMeshFromGeometry() { return { ok: true }; },
    setTransform() { return { ok: true }; },
    save_project() { return { ok: true }; },
    importGLBBase64() { return { ok: true }; }
  };
  const guarded = createCommandOnlyWorkspaceFacade(raw);
  assert.throws(() => guarded.scene, error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  assert.throws(() => guarded.createMeshFromGeometry({}), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  assert.throws(() => guarded.setTransform("mesh", {}), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  assert.throws(() => guarded.save_project(), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  assert.throws(() => guarded.importGLBBase64("base64"), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
});

test("only typed command bridge can perform a workspace mutation", async () => {
  const calls = [];
  const guarded = createCommandOnlyWorkspaceFacade({
    execute: async request => { calls.push(request); return { ok: true }; }
  });
  const result = await guarded.execute({ op: "run_modeler_command", command: { op: "MODEL.INSPECT" } });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  await assert.rejects(
    () => guarded.execute({ op: "create_mesh_geometry", positions: [0,0,0] }),
    error => error.code === "WORLD_FORGE_COMMAND_ONLY"
  );
  await assert.rejects(
    () => guarded.execute({ op: "create_primitive", type: "box" }),
    error => error.code === "WORLD_FORGE_COMMAND_ONLY"
  );
});

test("read-only workspace actions remain available but unknown actions are denied", async () => {
  const guarded = createCommandOnlyWorkspaceFacade({ execute: async request => ({ op: request.op }) });
  assert.deepEqual(await guarded.execute({ op: "inspect" }), { op: "inspect" });
  assert.deepEqual(await guarded.execute({ op: "set_camera", target: {} }), { op: "set_camera" });
  await assert.rejects(() => guarded.execute({ op: "unlisted_action" }), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
});

test("raw scene and checkpoint recovery are exposed only to the trusted QA fixture harness", async () => {
  const scene = { fixtureOnly: true };
  const raw = {
    scene,
    execute: async request => ({ ok: true, request }),
    restoreMfgCheckpoint(data) { return { restored: data.schemaVersion }; }
  };
  const production = createCommandOnlyWorkspaceFacade(raw);
  assert.throws(() => production.scene, error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  assert.throws(() => production.restoreMfgCheckpoint({ schemaVersion: 1 }), error => error.code === "WORLD_FORGE_COMMAND_ONLY");
  const fixture = createCommandOnlyWorkspaceFacade(raw, { allowTestFixtureAccess: true });
  assert.equal(fixture.scene, scene);
  assert.deepEqual(await fixture.restoreMfgCheckpoint({ schemaVersion: 1 }), { restored: 1 });
});

test("policy explicitly applies to every project and fails closed", () => {
  assert.equal(WORLD_FORGE_COMMAND_ONLY_POLICY.scope, "all-projects-all-modeling-methods");
  assert.equal(WORLD_FORGE_COMMAND_ONLY_POLICY.failClosed, true);
  assert.equal(WORLD_FORGE_COMMAND_ONLY_POLICY.workspaceEnvelope, "run_modeler_command");
  assert.equal(WORLD_FORGE_COMMAND_ONLY_POLICY.qaFixtureException, "trusted-playwright-init-flag-only");
});
