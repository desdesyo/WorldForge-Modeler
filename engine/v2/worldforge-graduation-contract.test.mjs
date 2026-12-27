import test from "node:test";
import assert from "node:assert/strict";
import { interpretWorldForgeDescription } from "./worldforge-gamer-language.mjs";
import {
  WORLD_FORGE_GRADUATION_TASK,
  WORLD_FORGE_GRADUATION_SCHEMA,
  buildWorldForgeGraduationWorkOrder,
  evaluateWorldForgeGraduationEvidence
} from "./worldforge-graduation-contract.mjs";

test("graduation curriculum defines cross-domain capstones and strict release criteria", () => {
  assert.equal(WORLD_FORGE_GRADUATION_TASK.schema, WORLD_FORGE_GRADUATION_SCHEMA);
  assert.deepEqual(WORLD_FORGE_GRADUATION_TASK.capstones.map(item => item.id), ["C1", "C2", "C3", "C4", "C5", "C6"]);
  assert.equal(WORLD_FORGE_GRADUATION_TASK.releaseCriteria.criticalViolationsAllowed, 0);
  assert.equal(WORLD_FORGE_GRADUATION_TASK.releaseCriteria.minimumVisualViews, 14);
});

test("library work order preserves explicit furniture and marks inferred architecture defaults", () => {
  const semantic = interpretWorldForgeDescription("Создай библиотеку с читальным залом, книжными стеллажами, столами и окнами");
  const order = buildWorldForgeGraduationWorkOrder(semantic);
  assert.equal(order.status, "blocked_missing_skills");
  assert.ok(order.explicitRequirements.some(item => item.conceptId === "architecture.bookcase"));
  assert.ok(order.explicitRequirements.some(item => item.conceptId === "architecture.table"));
  assert.ok(order.inferredDefaults.some(item => item.conceptId === "architecture.ceiling"));
  assert.equal(order.geometryGenerated, false);
  assert.ok(order.missingSkills.includes("interior.layout"));
});

test("courtyard work order preserves single-storey hard constraint and does not route to a cottage", () => {
  const semantic = interpretWorldForgeDescription("Построй жилой двор с одноэтажными зданиями, дорожками, деревьями и скамейками");
  const order = buildWorldForgeGraduationWorkOrder(semantic);
  assert.equal(order.scene.id, "scene.residential-courtyard");
  assert.ok(order.constraints.some(item => item.conceptId === "constraint.storeys" && item.value === 1));
  assert.ok(order.tasks.some(item => item.conceptId === "architecture.single-storey-building"));
  assert.equal(order.status, "blocked_missing_skills");
});

test("RPG spatial endpoints are bound from local grammar rather than catalog order", () => {
  const semantic = interpretWorldForgeDescription("Сделай деревню с таверной напротив кузницы и рядом с площадью");
  const order = buildWorldForgeGraduationWorkOrder(semantic);
  assert.equal(order.scene.id, "scene.rpg-village");
  assert.equal(order.relations.length, 2);
  assert.deepEqual([order.relations[0].sourceConceptId, order.relations[0].targetConceptId], ["architecture.tavern", "architecture.smithy"]);
  assert.deepEqual([order.relations[1].sourceConceptId, order.relations[1].targetConceptId], ["architecture.smithy", "environment.square"]);
  assert.ok(order.relations.every(item => !item.needsEntityBinding));
});

test("work order becomes authorable only when every required skill is registered and relations are bound", () => {
  const semantic = interpretWorldForgeDescription("Создай библиотеку с читальным залом и книжными стеллажами");
  const first = buildWorldForgeGraduationWorkOrder(semantic);
  const withSkills = buildWorldForgeGraduationWorkOrder(semantic, { availableSkills: first.requiredSkills });
  assert.equal(withSkills.status, "ready_for_authoring");
  assert.equal(withSkills.missingSkills.length, 0);
});


test("explicit spatial bindings are accepted only when both endpoint entities exist", () => {
  const semantic = interpretWorldForgeDescription("Сделай деревню с таверной напротив кузницы");
  const unboundSemantic = structuredClone(semantic);
  unboundSemantic.relations = unboundSemantic.relations.map(item => ({ ...item, sourceConceptId: null, targetConceptId: null, needsEntityBinding: true }));
  const initial = buildWorldForgeGraduationWorkOrder(unboundSemantic);
  const skills = initial.requiredSkills;
  const bound = buildWorldForgeGraduationWorkOrder(unboundSemantic, {
    availableSkills: skills,
    entityBindings: [{
      type: "opposite",
      evidence: "напротив",
      sourceConceptId: "architecture.tavern",
      targetConceptId: "architecture.smithy"
    }]
  });
  assert.equal(bound.status, "ready_for_authoring");
  assert.deepEqual(
    [bound.relations[0].sourceConceptId, bound.relations[0].targetConceptId],
    ["architecture.tavern", "architecture.smithy"]
  );
  const invalid = buildWorldForgeGraduationWorkOrder(unboundSemantic, {
    availableSkills: skills,
    entityBindings: [{
      type: "opposite",
      sourceConceptId: "architecture.tavern",
      targetConceptId: "missing.entity"
    }]
  });
  assert.equal(invalid.status, "needs_relation_binding");
  assert.equal(invalid.relations[0].needsEntityBinding, true);
});

test("ambiguous descriptions stop before skill selection or geometry", () => {
  const semantic = interpretWorldForgeDescription("магазин");
  const order = buildWorldForgeGraduationWorkOrder(semantic);
  assert.equal(order.status, "needs_input");
  assert.equal(order.geometryGenerated, false);
  assert.equal(order.tasks.length, 0);
});

test("graduation evidence fails closed when any required proof is missing", () => {
  const semantic = interpretWorldForgeDescription("Создай библиотеку с читальным залом");
  const workOrder = buildWorldForgeGraduationWorkOrder(semantic, { availableSkills: buildWorldForgeGraduationWorkOrder(semantic).requiredSkills });
  const partial = evaluateWorldForgeGraduationEvidence({ workOrder, executionReport: { completed: true, typedCommandsOnly: true } });
  assert.equal(partial.graduated, false);
  assert.ok(partial.blockers.length >= 4);
  const passed = evaluateWorldForgeGraduationEvidence({
    workOrder,
    executionReport: { completed: true, typedCommandsOnly: true, geometryGenerated: true },
    sceneReport: { passed: true },
    geometryReport: { passed: true },
    persistenceReport: { roundTripPassed: true },
    visualReport: { passed: true, viewCount: 14 },
    humanReview: { approved: true }
  });
  assert.equal(passed.graduated, true);
  assert.equal(passed.score, 100);
});

test("invalid schemas and malformed skill registries are rejected", () => {
  assert.throws(() => buildWorldForgeGraduationWorkOrder({ schema: "wrong" }), /current schema/);
  const semantic = interpretWorldForgeDescription("Создай библиотеку");
  assert.throws(() => buildWorldForgeGraduationWorkOrder(semantic, { availableSkills: ["ok", 1] }), /non-empty skill IDs/);
});
