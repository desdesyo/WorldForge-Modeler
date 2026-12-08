import test from "node:test";
import assert from "node:assert/strict";
import {
  CAT_FIGURINE_AUTONOMOUS_PLAN,
  WORLD_FORGE_EMPTY_ARGS,
  createWorldForgeToolRegistry,
  runWorldForgePlan
} from "./worldforge-agent-orchestrator.mjs";

test("cat production plan executes trusted tools in dependency order and requires acceptance", async () => {
  const registry = createWorldForgeToolRegistry();
  const calls = [];
  for (const name of CAT_FIGURINE_AUTONOMOUS_PLAN.map(step => step.tool)) {
    registry.register(name, WORLD_FORGE_EMPTY_ARGS, async () => {
      calls.push(name);
      return name === "accept_artifact" ? { accepted: true } : { ok: true };
    });
  }
  const result = await runWorldForgePlan({ registry, plan: CAT_FIGURINE_AUTONOMOUS_PLAN });
  assert.equal(result.status, "completed");
  assert.deepEqual(calls, CAT_FIGURINE_AUTONOMOUS_PLAN.map(step => step.tool));
});

test("orchestrator stops immediately when a real tool operation fails", async () => {
  const registry = createWorldForgeToolRegistry();
  let laterRan = false;
  registry.register("first_tool", WORLD_FORGE_EMPTY_ARGS, async () => { throw new Error("geometry invalid"); });
  registry.register("later_tool", WORLD_FORGE_EMPTY_ARGS, async () => { laterRan = true; return { ok: true }; });
  const result = await runWorldForgePlan({ registry, plan: [
    { tool: "first_tool", arguments: {} },
    { tool: "later_tool", arguments: {} }
  ] });
  assert.equal(result.status, "failed");
  assert.equal(laterRan, false);
  assert.match(result.message, /geometry invalid/);
});

test("orchestrator never reports completion without explicit artifact acceptance", async () => {
  const registry = createWorldForgeToolRegistry();
  registry.register("inspect", WORLD_FORGE_EMPTY_ARGS, async () => ({ ok: true }));
  const result = await runWorldForgePlan({ registry, plan: [{ tool: "inspect", arguments: {} }] });
  assert.equal(result.status, "needs_review");
});

test("tool registry rejects unknown and extra arguments", async () => {
  const registry = createWorldForgeToolRegistry();
  registry.register("safe_tool", {
    type: "object",
    properties: { count: { type: "number" } },
    required: ["count"],
    additionalProperties: false
  }, async args => args);
  await assert.rejects(() => registry.execute("missing_tool", {}), /not registered/);
  await assert.rejects(() => registry.execute("safe_tool", { count: 1, shell: "bad" }), /unexpected arguments/);
  await assert.rejects(() => registry.execute("safe_tool", {}), /missing arguments/);
});
