import test from "node:test";
import assert from "node:assert/strict";
import {getWorldForgeGamerVocabulary,interpretWorldForgeDescription,normalizeGamerText,WORLDFORGE_LANGUAGE_SCHEMA} from "./worldforge-gamer-language.mjs";

test("normalizes Russian gamer text and ё/ё spelling", () => {
  assert.equal(normalizeGamerText("  СТАРЫЙ ЁЖИК — КАЛАШ  "), "старый ежик калаш");
});

test("resolves common gamer slang to canonical game concepts", () => {
  const result = interpretWorldForgeDescription("Сделай старый калаш с длинным магазином и оптикой");
  assert.equal(result.schema, WORLDFORGE_LANGUAGE_SCHEMA);
  assert.equal(result.status, "interpreted");
  assert.ok(result.objects.some(item => item.id === "weapon.ak"));
  assert.ok(result.objects.some(item => item.id === "weapon.magazine"));
  assert.ok(result.objects.some(item => item.id === "weapon.sight"));
  assert.ok(result.descriptors.some(item => item.id === "condition.worn"));
  assert.ok(result.descriptors.some(item => item.id === "shape.long"));
});

test("recognizes FPS slang and equipment", () => {
  const result = interpretWorldForgeDescription("авик, дигл, броня и хилка");
  const ids = result.objects.map(item => item.id);
  assert.ok(ids.includes("weapon.awp"));
  assert.ok(ids.includes("weapon.desert-eagle"));
  assert.ok(ids.includes("gear.armor"));
  assert.ok(ids.includes("item.medkit"));
});

test("does not guess the meaning of an isolated ambiguous word", () => {
  const result = interpretWorldForgeDescription("магазин");
  assert.equal(result.status, "ambiguous");
  assert.equal(result.requiresClarification, true);
  assert.deepEqual(result.objects[0].ambiguity, ["weapon.magazine", "retail.shop"]);
});

test("uses context to resolve magazine as a weapon part", () => {
  const result = interpretWorldForgeDescription("длинный магазин для автомата и патроны");
  assert.ok(result.objects.some(item => item.id === "weapon.magazine"));
  assert.equal(result.requiresClarification, false);
});

test("does not confuse a retail shop with a weapon magazine", () => {
  const result = interpretWorldForgeDescription("магазин с товарами и кассой");
  assert.equal(result.objects.some(item => item.id === "weapon.magazine"), false);
});

test("provides an expandable finite vocabulary rather than model templates", () => {
  const vocabulary = getWorldForgeGamerVocabulary();
  assert.equal(vocabulary.schema, WORLDFORGE_LANGUAGE_SCHEMA);
  assert.ok(vocabulary.concepts.length >= 25);
  assert.ok(vocabulary.descriptors.length >= 10);
});


test("understands a library as an interior scene with a reading-hall composition", () => {
  const result = interpretWorldForgeDescription("Создай библиотеку с большим читальным залом, книжными стеллажами, столами и окнами");
  assert.equal(result.scene.id, "scene.library");
  assert.equal(result.scene.scope, "interior");
  const componentIds = result.scene.components.map(item => item.conceptId);
  assert.ok(result.objects.some(item => item.id === "architecture.library"));
  assert.ok(result.objects.some(item => item.id === "architecture.reading-hall"));
  assert.ok(componentIds.includes("architecture.bookcase"));
  assert.ok(componentIds.includes("architecture.table"));
  assert.ok(componentIds.includes("architecture.ceiling"));
  assert.equal(result.scene.geometryPlanGenerated, false);
});

test("understands a residential courtyard and preserves the single-storey constraint", () => {
  const result = interpretWorldForgeDescription("Построй жилой двор с одноэтажными зданиями, дорожками, деревьями и скамейками");
  assert.equal(result.scene.id, "scene.residential-courtyard");
  assert.equal(result.scene.scope, "outdoor");
  assert.ok(result.objects.some(item => item.id === "architecture.single-storey-building"));
  assert.ok(result.objects.some(item => item.id === "environment.path"));
  assert.ok(result.objects.some(item => item.id === "environment.tree"));
  assert.ok(result.objects.some(item => item.id === "environment.bench"));
  assert.ok(result.scene.components.some(item => item.conceptId === "constraint.storeys" && item.value === 1));
});

test("understands an RPG village as a coherent environment category", () => {
  const result = interpretWorldForgeDescription("Сделай средневековую RPG-деревню с таверной, кузницей и центральной площадью");
  assert.equal(result.scene.id, "scene.rpg-village");
  assert.ok(result.objects.some(item => item.id === "architecture.tavern"));
  assert.ok(result.objects.some(item => item.id === "architecture.smithy"));
  assert.ok(result.objects.some(item => item.id === "environment.square"));
  assert.ok(result.scene.components.some(item => item.conceptId === "environment.path"));
});

test("extracts spatial relation intent without inventing exact coordinates", () => {
  const result = interpretWorldForgeDescription("Поставь таверну напротив кузницы и рядом с площадью");
  assert.ok(result.relations.some(item => item.type === "opposite"));
  assert.ok(result.relations.some(item => item.type === "near"));
  assert.ok(result.relations.every(item => item.needsEntityBinding === false));
});


test("binds spatial relation endpoints to the nearest named scene entities", () => {
  const opposite = interpretWorldForgeDescription("Создай RPG-деревню с таверной напротив кузницы");
  assert.equal(opposite.relations[0].type, "opposite");
  assert.equal(opposite.relations[0].sourceConceptId, "architecture.tavern");
  assert.equal(opposite.relations[0].targetConceptId, "architecture.smithy");
  assert.equal(opposite.relations[0].needsEntityBinding, false);

  const behind = interpretWorldForgeDescription("Создай деревню, река за деревней");
  assert.equal(behind.relations[0].type, "behind");
  assert.equal(behind.relations[0].sourceConceptId, "environment.river");
  assert.equal(behind.relations[0].targetConceptId, "environment.village");
  assert.equal(behind.relations[0].needsEntityBinding, false);
});

test("does not invent spatial relation endpoints when a referenced entity is absent", () => {
  const result = interpretWorldForgeDescription("Создай RPG-деревню напротив");
  assert.equal(result.relations[0].needsEntityBinding, true);
  assert.equal(result.relations[0].sourceConceptId, "environment.village");
  assert.equal(result.relations[0].targetConceptId, null, JSON.stringify(result.relations));
});
