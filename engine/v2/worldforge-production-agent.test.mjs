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


test("hunting knife creation waits for two saved references instead of generating placeholder geometry", () => {
  const plan = planWorldForgeProduction({ prompt: "Создай охотничий нож", referenceCount: 0 });
  assert.equal(plan.status, "needs_input");
  assert.equal(plan.route, "reference-driven-command-reconstruction");
  assert.equal(plan.requiredReferenceCount, 2);
  assert.equal(plan.geometryGenerated, false);
  assert.equal(plan.plan.length, 0);
});

test("hunting knife authoring emits only a typed provenance plan after exact references and project are supplied", () => {
  const plan = planWorldForgeProduction({
    prompt: "Смоделируй охотничий нож по референсам",
    referenceCount: 2,
    referenceIds: ["knife-front", "knife-side"],
    activeModelId: "hunting-knife-project"
  });
  assert.equal(plan.status, "ready");
  assert.equal(plan.route, "reference-driven-command-reconstruction");
  assert.equal(plan.geometryGenerated, false);
  assert.equal(plan.humanApprovalRequired, true);
  assert.equal(plan.plan.length, 1);
  assert.deepEqual(plan.plan[0], {
    op: "AUTHORING.PLAN.CREATE",
    planId: "hunting-knife-hunting-knife-project",
    objectName: "Охотничий нож",
    objectType: "non-functional-game-prop",
    referenceIds: ["knife-front", "knife-side"],
    units: "millimetres",
    coordinateFrame: { right: "+X", up: "+Y", forward: "+Z" }
  });
  assert.ok(!plan.plan.some(command => command.op === "GEOMETRY.CREATE_MESH"));
});

test("hunting knife plan refuses guessed reference IDs and missing editable project", () => {
  const guessed = planWorldForgeProduction({
    prompt: "Create a hunting knife",
    referenceCount: 2,
    activeModelId: "hunting-knife-project"
  });
  assert.equal(guessed.status, "needs_input");
  assert.match(guessed.question, /точные ID/);
  const noProject = planWorldForgeProduction({
    prompt: "Create a hunting knife",
    referenceCount: 2,
    referenceIds: ["front", "side"]
  });
  assert.equal(noProject.status, "needs_input");
  assert.match(noProject.question, /отдельный редактируемый проект/);
});

test("reference count accepts the full authoring-plan limit", () => {
  assert.throws(() => planWorldForgeProduction({ prompt: "Create a hunting knife", referenceCount: 21 }), /0 до 20/);
});


test("unsupported gamer slang still receives a structured semantic interpretation", () => {
  const plan = planWorldForgeProduction({ prompt: "Сделай старый калаш с длинным магазином и оптикой" });
  assert.equal(plan.status, "blocked");
  assert.equal(plan.route, "unsupported");
  assert.ok(plan.semanticInterpretation);
  assert.ok(plan.semanticInterpretation.objects.some(item => item.id === "weapon.ak"));
  assert.ok(plan.semanticInterpretation.objects.some(item => item.id === "weapon.magazine"));
  assert.ok(plan.semanticInterpretation.objects.some(item => item.id === "weapon.sight"));
  assert.ok(plan.semanticInterpretation.descriptors.some(item => item.id === "condition.worn"));
});


test("unsupported architecture and environment requests retain whole-scene semantics in the production planner", () => {
  const library = planWorldForgeProduction({ prompt: "Создай библиотеку с читальным залом и книжными стеллажами" });
  assert.equal(library.route, "scene-authoring");
  assert.equal(library.semanticInterpretation.scene.id, "scene.library");
  assert.ok(library.semanticInterpretation.scene.components.some(item => item.conceptId === "architecture.bookcase"));

  const courtyard = planWorldForgeProduction({ prompt: "Построй жилой двор с одноэтажными зданиями" });
  assert.equal(courtyard.route, "scene-authoring");
  assert.equal(courtyard.semanticInterpretation.scene.id, "scene.residential-courtyard");
  assert.ok(courtyard.semanticInterpretation.scene.components.some(item => item.conceptId === "constraint.storeys" && item.value === 1));
});


test("supported scenes receive executable typed mesh plans without claiming geometry already exists", () => {
  const library = planWorldForgeProduction({ prompt: "Создай библиотеку с читальным залом и книжными стеллажами" });
  assert.equal(library.route, "scene-authoring");
  assert.equal(library.status, "ready");
  assert.equal(library.geometryGenerated, false);
  assert.equal(library.sceneAuthoringWorkOrder.status, "ready_for_authoring");
  assert.ok(library.sceneAuthoringWorkOrder.explicitRequirements.some(item => item.conceptId === "architecture.bookcase"));
  assert.ok(library.sceneAuthoringPlan.commands.some(item => item.op === "GEOMETRY.CREATE_MESH"));

  const courtyard = planWorldForgeProduction({ prompt: "Построй жилой двор с одноэтажными зданиями, деревьями и дорожками" });
  assert.equal(courtyard.route, "scene-authoring");
  assert.ok(courtyard.sceneAuthoringWorkOrder.constraints.some(item => item.conceptId === "constraint.storeys" && item.value === 1));
  assert.ok(courtyard.sceneAuthoringPlan.expected.meshCount >= 40);
});

test("Production Agent blocks scene authoring when registered skills are explicitly unavailable", () => {
  const result = planWorldForgeProduction({ prompt: "Сделай RPG-деревню с таверной и кузницей", availableAuthoringSkills: [] });
  assert.equal(result.status, "blocked");
  assert.ok(result.sceneAuthoringWorkOrder.missingSkills.length > 0);
  assert.equal(result.sceneAuthoringWorkOrder.completionClaimAllowed, false);
});
