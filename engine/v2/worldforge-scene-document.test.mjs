import test from "node:test";
import assert from "node:assert/strict";
import {
  applyWorldForgeSceneCommand,
  createWorldForgeSceneDocument,
  createWorldForgeSceneHistory,
  validateWorldForgeSceneDocument
} from "./worldforge-scene-document.mjs";

const empty = () => createWorldForgeSceneDocument({ modelId: "fixture-model" });

test("creates stable scene objects and validates parent hierarchy", () => {
  let doc = empty();
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "assembly", name: "Assembly" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "receiver", name: "Receiver", parentId: "assembly" });
  assert.equal(doc.objects[1].parentId, "assembly");
  assert.deepEqual(doc.objects[1].transform, { position: {x:0,y:0,z:0}, rotation: {x:0,y:0,z:0}, scale: {x:1,y:1,z:1} });
});

test("rejects duplicate IDs, missing parents and hierarchy cycles atomically", () => {
  let doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B", parentId: "a" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "a", name: "Duplicate" }), /object ID already exists/i);
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "c", name: "C", parentId: "missing" }), /not found/i);
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.REPARENT", objectId: "a", parentId: "b" }), /cycle/i);
  assert.equal(doc.objects[0].parentId, null);
});

test("mesh component ownership is unique and detach keeps object identity", () => {
  let doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "body", name: "Body" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.ATTACH", componentId: "mesh-body", objectId: "body", type: "mesh", meshName: "receiver_mesh" });
  assert.deepEqual(doc.objects[0].componentIds, ["mesh-body"]);
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.ATTACH", componentId: "mesh-copy", objectId: "body", type: "mesh", meshName: "receiver_mesh" }), /already attached/i);
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.DETACH", componentId: "mesh-body" });
  assert.equal(doc.components.length, 0);
  assert.deepEqual(doc.objects[0].componentIds, []);
});

test("dependency graph rejects missing references and cycles", () => {
  let doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.DEPENDENCY.ADD", dependencyId: "ab", from: "a", to: "b", kind: "instance-of" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.DEPENDENCY.ADD", dependencyId: "ba", from: "b", to: "a", kind: "depends-on" }), /cycle/i);
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.DEPENDENCY.ADD", dependencyId: "bad", from: "a", to: "missing", kind: "depends-on" }), /missing/i);
  assert.equal(doc.dependencies.length, 1);
});

test("delete refuses owned components, child objects and dependency references", () => {
  let doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B", parentId: "a" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.DELETE", objectId: "a" }), /child objects/i);
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.DELETE", objectId: "b" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.ATTACH", componentId: "c", objectId: "a", type: "locator" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.DELETE", objectId: "a" }), /components/i);
});

test("transactions commit as one undo step and rollback without changing committed state", () => {
  const history = createWorldForgeSceneHistory(empty());
  history.begin("tx-1", "Create assembly");
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B", parentId: "a" });
  assert.equal(history.snapshot().objects.length, 2);
  assert.equal(history.canUndo, false);
  history.commit("tx-1");
  assert.equal(history.snapshot().revision, 2);
  assert.equal(history.canUndo, true);
  assert.equal(history.undo().document.objects.length, 0);
  assert.equal(history.canRedo, true);
  assert.equal(history.redo().document.objects.length, 2);
  history.begin("tx-2", "Temporary object");
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "temp", name: "Temporary" });
  history.rollback("tx-2");
  assert.equal(history.snapshot().objects.some(item => item.id === "temp"), false);
});

test("failed transaction commit is atomic and clears the pending transaction", () => {
  const history = createWorldForgeSceneHistory(empty());
  history.begin("tx-fail");
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  assert.throws(() => history.apply({ op: "SCENE.OBJECT.REPARENT", objectId: "a", parentId: "a" }), /cycle/i);
  history.rollback("tx-fail");
  assert.equal(history.transactionOpen, false);
  assert.equal(history.snapshot().objects.length, 0);
});

test("a divergent edit after undo invalidates the redo branch", () => {
  const history = createWorldForgeSceneHistory(empty());
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  history.undo();
  assert.equal(history.canRedo, true);
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B" });
  assert.equal(history.canRedo, false);
  assert.equal(history.snapshot().objects.map(item => item.id).join(","), "b");
});

test("transform updates are validated and undoable", () => {
  const history = createWorldForgeSceneHistory(empty());
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  history.apply({ op: "SCENE.OBJECT.TRANSFORM", objectId: "a", transform: { position: {x:1,y:2,z:3}, scale: {x:2,y:2,z:2} } });
  assert.deepEqual(history.snapshot().objects[0].transform.position, {x:1,y:2,z:3});
  assert.throws(() => history.apply({ op: "SCENE.OBJECT.TRANSFORM", objectId: "a", transform: { scale: {x:0,y:1,z:1} } }), /cannot be zero/i);
  assert.deepEqual(history.undo().document.objects[0].transform.position, {x:0,y:0,z:0});
});

test("document validation detects corrupt component indexes", () => {
  const doc = empty();
  const corrupt = structuredClone(doc);
  corrupt.objects.push({ id: "x", name: "X", parentId: null, transform: { position: {x:0,y:0,z:0}, rotation: {x:0,y:0,z:0}, scale: {x:1,y:1,z:1} }, componentIds: ["missing"] });
  assert.throws(() => validateWorldForgeSceneDocument(corrupt), /ownership mismatch/i);
});

test("undo and redo revisions remain monotonic and history survives serialization", () => {
  const history = createWorldForgeSceneHistory(empty());
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "a", name: "A" });
  history.apply({ op: "SCENE.OBJECT.CREATE", objectId: "b", name: "B" });
  const state = history.exportState();
  const restored = createWorldForgeSceneHistory(history.snapshot(), { historyState: state });
  const undo1 = restored.undo().document;
  const undo2 = restored.undo().document;
  assert.ok(undo2.revision > undo1.revision);
  const redo = restored.redo().document;
  assert.ok(redo.revision > undo2.revision);
  assert.equal(redo.objects.length, 1);
});

test("object and component IDs share one stable entity namespace", () => {
  const doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "same-id", name: "Object" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.ATTACH", componentId: "same-id", objectId: "same-id", type: "locator" }), /duplicate scene entity/i);
});

test("component detach refuses to silently discard dependency edges", () => {
  let doc = applyWorldForgeSceneCommand(empty(), { op: "SCENE.OBJECT.CREATE", objectId: "body", name: "Body" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.ATTACH", componentId: "mesh-body", objectId: "body", type: "mesh", meshName: "body_mesh" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.OBJECT.CREATE", objectId: "detail", name: "Detail" });
  doc = applyWorldForgeSceneCommand(doc, { op: "SCENE.DEPENDENCY.ADD", dependencyId: "detail-needs-body", from: "detail", to: "mesh-body", kind: "requires" });
  assert.throws(() => applyWorldForgeSceneCommand(doc, { op: "SCENE.COMPONENT.DETACH", componentId: "mesh-body" }), /remove those dependencies/i);
  assert.equal(doc.components.length, 1);
  assert.equal(doc.dependencies.length, 1);
});
