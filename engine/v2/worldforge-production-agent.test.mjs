import test from "node:test";
import assert from "node:assert/strict";
import { planWorldForgeProduction } from "./worldforge-production-agent.mjs";

test("new authored asset requests are blocked unless a typed command plan exists", () => {
  for (const prompt of [
    "Смоделируй шариковую ручку",
    "Создай охотничий нож",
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

test("geometry-operation shortcuts are blocked until the agent emits typed bridge commands", () => {
  const plan = planWorldForgeProduction({ prompt: "Сделай mirror для P90", activeModelId: "p90" });
  assert.equal(plan.status, "blocked");
  assert.equal(plan.route, "command-only-required");
  assert.equal(plan.plan.length, 0);
  assert.match(plan.reason, /WORLD_FORGE_COMMAND_ONLY/);
});

test("opening an existing model never invokes an authored generator", () => {
  const plan = planWorldForgeProduction({ prompt: "Открой коттедж", referenceCount: 0 });
  assert.equal(plan.status, "needs_input");
  assert.equal(plan.route, "open-existing-project");
  assert.equal(plan.plan.length, 0);
});
