import test from "node:test";
import assert from "node:assert/strict";
import { prepareWorldForgeImportMetadata } from "./worldforge-project-import-metadata.mjs";

test("shared project import strips diagnostic command history", () => {
  const source = {
    modelId: "knife-01",
    semanticModel: { components: [{ id: "blade" }] },
    commandHistory: Array.from({ length: 20 }, (_, index) => ({
      command: { op: "MODEL.INSPECT", payload: "x".repeat(80000) },
      result: { report: "y".repeat(1000), index }
    }))
  };
  const prepared = prepareWorldForgeImportMetadata(source);
  assert.equal(prepared.modelId, "knife-01");
  assert.deepEqual(prepared.semanticModel, source.semanticModel);
  assert.equal("commandHistory" in prepared, false);
  assert.equal("commandHistory" in source, true);
  assert.ok(new TextEncoder().encode(JSON.stringify(prepared)).length < 1_000_000);
});

test("shared project import preserves normal plain metadata", () => {
  const source = { modelId: "knife-01", camera: { alpha: 1 }, liveModifiers: [] };
  assert.deepEqual(prepareWorldForgeImportMetadata(source), source);
});

test("shared project import rejects non-plain or still oversized metadata", () => {
  assert.throws(() => prepareWorldForgeImportMetadata([]), /plain object/i);
  assert.throws(() => prepareWorldForgeImportMetadata({ huge: "x".repeat(1_000_001) }), /1 MB/i);
});
