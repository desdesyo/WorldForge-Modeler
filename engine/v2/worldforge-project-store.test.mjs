import test from "node:test";
import assert from "node:assert/strict";
import {
  createWorldForgeProject, validateWorldForgeProject,
  createMemoryWorldForgeProjectStore
} from "./worldforge-project-store.mjs";

const make = (overrides = {}) => createWorldForgeProject({
  id: "project-1", name: "Test prop", modelId: "test-prop",
  asset: new Uint8Array([0x67,0x6c,0x54,0x46]), metadata: { source: "worldforge" },
  createdAt: 10, updatedAt: 10, ...overrides
});

test("WorldForge project documents validate and preserve binary GLB payloads", () => {
  const project = make();
  assert.equal(project.schemaVersion, 1);
  assert.equal(project.asset.byteLength, 4);
  assert.equal(validateWorldForgeProject(project), project);
});

test("WorldForge project documents reject unsafe or incomplete records", () => {
  assert.throws(() => make({ name: " " }), /name/i);
  assert.throws(() => make({ id: "../project" }), /id/i);
  assert.throws(() => make({ asset: null }), /binary asset/i);
  assert.throws(() => make({ metadata: { bad: 1n } }), /JSON-serializable/i);
  assert.throws(() => make({ updatedAt: 1 }), /timestamps/i);
});

test("memory project store supports save, list, get, delete and close", async () => {
  const store = createMemoryWorldForgeProjectStore();
  const first = make();
  const second = make({ id: "project-2", name: "Newer prop", createdAt: 20, updatedAt: 20 });
  await store.save(first);
  await store.save(second);
  assert.equal((await store.get("project-1")).name, "Test prop");
  assert.deepEqual((await store.list()).map(item => item.id), ["project-2", "project-1"]);
  assert.equal(await store.delete("project-1"), true);
  assert.equal(await store.get("project-1"), null);
  store.close();
  await assert.rejects(store.list(), /closed/i);
});
