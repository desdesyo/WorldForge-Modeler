import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanupInvalidWorldForgeCommandHistory,
  compactWorldForgeCommandHistory,
  readWorldForgeCommandHistory,
  saveWorldForgeCommandHistory
} from "./worldforge-command-history.mjs";

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem(key, value) { data.set(key, String(value)); },
    removeItem: key => data.delete(key),
    data
  };
}

test("history is bounded by entry count and payload size", () => {
  const history = Array.from({ length: 80 }, (_, index) => ({
    at: new Date(index * 1000).toISOString(),
    command: { op: "GEOMETRY.CREATE_MESH", payload: "x".repeat(5000) },
    result: { ok: true, summary: "created" }
  }));
  const compact = compactWorldForgeCommandHistory(history);
  assert.ok(compact.length <= 24);
  assert.ok(new TextEncoder().encode(JSON.stringify(compact)).length <= 64 * 1024);
  assert.equal(compact.at(-1).command.op, "GEOMETRY.CREATE_MESH");
});

test("null project identity never creates a null-suffixed storage key", () => {
  const storage = memoryStorage();
  const result = saveWorldForgeCommandHistory(storage, "worldforge-command-history:null", [{ command: { op: "MODEL.INSPECT" } }]);
  assert.equal(result.saved, false);
  assert.equal(storage.data.size, 0);
  assert.deepEqual(readWorldForgeCommandHistory(storage, "worldforge-command-history:null"), []);
});

test("quota errors prune history and never escape to the command caller", () => {
  const backing = memoryStorage();
  let writes = 0;
  const storage = {
    getItem: backing.getItem,
    removeItem: backing.removeItem,
    setItem(key, value) {
      writes++;
      if (value.length > 180) throw new Error("quota exceeded");
      backing.setItem(key, value);
    }
  };
  const history = Array.from({ length: 12 }, (_, index) => ({
    at: new Date(index * 1000).toISOString(),
    command: { op: "MODEL.INSPECT", payload: "large".repeat(80) },
    result: { ok: true, summary: "done" }
  }));
  const result = saveWorldForgeCommandHistory(storage, "worldforge-command-history:knife-01", history);
  assert.equal(result.saved, true);
  assert.ok(writes > 1);
  assert.equal(readWorldForgeCommandHistory(storage, "worldforge-command-history:knife-01").length, 1);
});

test("storage unavailable falls back to bounded memory result", () => {
  const storage = { setItem() { throw new Error("quota"); }, removeItem() { throw new Error("quota"); } };
  const result = saveWorldForgeCommandHistory(storage, "worldforge-command-history:knife-01", [{ command: { op: "MODEL.INSPECT" } }]);
  assert.equal(result.saved, false);
  assert.equal(result.history.length, 1);
});

test("legacy null and undefined identity keys are cleaned without touching valid projects", () => {
  const storage = memoryStorage({
    "worldforge-command-history:null": "[1]",
    "worldforge-command-history:undefined": "[2]",
    "worldforge-command-history:knife-01": "[3]"
  });
  assert.equal(cleanupInvalidWorldForgeCommandHistory(storage), 2);
  assert.equal(storage.getItem("worldforge-command-history:null"), null);
  assert.equal(storage.getItem("worldforge-command-history:undefined"), null);
  assert.equal(storage.getItem("worldforge-command-history:knife-01"), "[3]");
});
