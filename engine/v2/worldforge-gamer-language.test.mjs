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
