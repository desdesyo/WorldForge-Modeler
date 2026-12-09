import test from "node:test";
import assert from "node:assert/strict";
import { planWorldForgeProduction } from "./worldforge-production-agent.mjs";

test("new authored asset requests are blocked unless a typed command plan exists", () => {
  for (const prompt of [
    "Смоделируй шариковую ручку",
    "Build a cat figurine",
    "Создай бутылку тархуна",
    "Создай P90"
  ]) {
    const plan = planWorldForgeProduction({ prompt, referenceCount: 0 });
    assert.equal(plan.status, "blocked", prompt);
    assert.equal(plan.route, "command-only-required", prompt);
    assert.equal(plan.plan.length, 0, prompt);
    assert.match(plan.reason, /WORLD_FORGE_COMMAND_ONLY/);
  }
});

test("existing supported geometry operations still route through typed modeling commands", () => {
  const plan = planWorldForgeProduction({ prompt: "Сделай mirror для P90", activeModelId: "p90" });
  assert.equal(plan.status, "ready");
  assert.equal(plan.route, "mfg-geometry-operation");
  assert.ok(plan.plan.some(step => step.tool === "create_mfg_geometry_variant"));
});

test("opening an existing authored preset is not treated as an edit request", () => {
  const plan = planWorldForgeProduction({ prompt: "Открой коттедж", referenceCount: 0 });
  assert.equal(plan.status, "ready");
  assert.equal(plan.route, "open-existing-specialist");
});
