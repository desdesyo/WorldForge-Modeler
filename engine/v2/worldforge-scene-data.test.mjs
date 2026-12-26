import test from "node:test";
import assert from "node:assert/strict";
import {
  createWorldForgeScene, validateWorldForgeScene, createWorldForgeSceneStore
} from "./worldforge-scene-data.mjs";

const base = () => createWorldForgeScene({
  id: "scene-main", name: "Main scene", createdAt: 100, updatedAt: 100,
  objects: [{ id: "object-root", name: "Root", parentId: null, metadata: {} }],
  components: [{ id: "component-mesh", objectId: "object-root", type: "geometry.mesh", data: { vertices: 3 } }]
});
const store = options => createWorldForgeSceneStore(base(), { now: () => 200, ...options });

test("creates a versioned scene document with stable entity identifiers", () => {
  const scene = base();
  assert.equal(scene.schemaVersion, 1);
  assert.equal(scene.objects[0].id, "object-root");
  assert.equal(validateWorldForgeScene(scene), true);
});

test("rejects duplicate IDs across objects, components and dependencies", () => {
  assert.throws(() => createWorldForgeScene({
    id: "s", name: "Scene", createdAt: 1, updatedAt: 1,
    objects: [{ id: "same", name: "A", parentId: null, metadata: {} }],
    components: [{ id: "same", objectId: "same", type: "geometry.mesh", data: {} }]
  }), /Duplicate scene identifier/);
});

test("validates object parents and rejects hierarchy cycles", () => {
  assert.throws(() => createWorldForgeScene({
    id: "s", name: "Scene", createdAt: 1, updatedAt: 1,
    objects: [
      { id: "a", name: "A", parentId: "b", metadata: {} },
      { id: "b", name: "B", parentId: "a", metadata: {} }
    ]
  }), /hierarchy contains a cycle/);
});

test("validates component ownership and JSON-safe component data", () => {
  const scene = base();
  scene.components[0].objectId = "missing";
  assert.throws(() => validateWorldForgeScene(scene), /missing object/);
  const invalid = base();
  invalid.components[0].data.bad = Infinity;
  assert.throws(() => validateWorldForgeScene(invalid), /finite numbers/);
});

test("creates objects, components and dependencies in one atomic transaction", () => {
  const s = store();
  const { scene } = s.transact("Add assembly", tx => {
    tx.createObject({ id: "object-handle", name: "Handle", parentId: "object-root", metadata: { material: "steel" } });
    tx.createComponent({ id: "component-handle-mesh", objectId: "object-handle", type: "geometry.mesh", data: { vertices: 24 } });
    tx.addDependency({
      id: "dep-handle-root",
      from: { kind: "component", id: "component-handle-mesh" },
      to: { kind: "object", id: "object-root" },
      relation: "derived-from"
    });
  });
  assert.equal(scene.revision, 1);
  assert.equal(scene.objects.length, 2);
  assert.equal(scene.components.length, 2);
  assert.equal(scene.dependencies.length, 1);
});

test("failed validation rolls back every draft change without mutating the scene", () => {
  const s = store();
  assert.throws(() => s.transact("Invalid edit", tx => {
    tx.createObject({ id: "object-bad", name: "Bad", parentId: "missing", metadata: {} });
  }), /missing parent/);
  assert.equal(s.getSnapshot().objects.length, 1);
  assert.equal(s.getSnapshot().revision, 0);
  assert.equal(s.canUndo, false);
});

test("optimistic concurrent transactions reject stale commits", () => {
  const s = store();
  const first = s.beginTransaction("First");
  const second = s.beginTransaction("Second");
  first.createObject({ id: "object-a", name: "A" });
  second.createObject({ id: "object-b", name: "B" });
  first.commit();
  assert.throws(() => second.commit(), /transaction conflict/);
  second.rollback();
  assert.equal(s.getSnapshot().objects.some(item => item.id === "object-b"), false);
});

test("undo and redo restore complete scene snapshots with monotonic revisions", () => {
  const s = store();
  s.transact("Add object", tx => tx.createObject({ id: "object-a", name: "A" }));
  assert.equal(s.getSnapshot().objects.length, 2);
  const undone = s.undo();
  assert.equal(undone.objects.length, 1);
  assert.equal(undone.revision, 2);
  const redone = s.redo();
  assert.equal(redone.objects.length, 2);
  assert.equal(redone.revision, 3);
});

test("cascade deletion removes descendants, components and connected dependencies", () => {
  const s = store();
  s.transact("Build hierarchy", tx => {
    tx.createObject({ id: "child", name: "Child", parentId: "object-root" });
    tx.createComponent({ id: "child-mesh", objectId: "child", type: "geometry.mesh" });
    tx.addDependency({
      id: "child-dep", from: { kind: "component", id: "child-mesh" },
      to: { kind: "object", id: "object-root" }, relation: "references"
    });
  });
  assert.throws(() => s.transact("Unsafe delete", tx => tx.deleteObject("object-root")), /child objects/);
  s.transact("Cascade delete", tx => tx.deleteObject("object-root", { cascade: true }));
  const scene = s.getSnapshot();
  assert.equal(scene.objects.length, 0);
  assert.equal(scene.components.length, 0);
  assert.equal(scene.dependencies.length, 0);
});

test("dependency graph rejects missing endpoints and cycles", () => {
  const s = store();
  assert.throws(() => s.transact("Missing dependency", tx => tx.addDependency({
    id: "dep-missing", from: { kind: "object", id: "object-root" },
    to: { kind: "object", id: "missing" }, relation: "references"
  })), /missing scene entity/);
  s.transact("Add peer", tx => tx.createObject({ id: "object-peer", name: "Peer" }));
  assert.throws(() => s.transact("Cycle", tx => {
    tx.addDependency({ id: "dep-a", from: { kind: "object", id: "object-root" }, to: { kind: "object", id: "object-peer" } });
    tx.addDependency({ id: "dep-b", from: { kind: "object", id: "object-peer" }, to: { kind: "object", id: "object-root" } });
  }), /dependency graph contains a cycle/);
});

test("snapshots and transaction return values cannot mutate committed scene state", () => {
  const s = store();
  const exposed = s.getSnapshot();
  exposed.objects[0].name = "Corrupted";
  s.transact("Add", tx => tx.createObject({ id: "object-a", name: "A" }));
  assert.equal(s.getSnapshot().objects[0].name, "Root");
});

test("subscribers receive committed snapshots and can unsubscribe", () => {
  const s = store();
  const seen = [];
  const unsubscribe = s.subscribe(scene => seen.push(scene.revision));
  s.transact("One", tx => tx.createObject({ id: "object-a", name: "A" }));
  unsubscribe();
  s.transact("Two", tx => tx.createObject({ id: "object-b", name: "B" }));
  assert.deepEqual(seen, [1]);
});

test("history is bounded and a new commit clears the redo branch", () => {
  const s = store({ historyLimit: 2 });
  for (let i = 0; i < 3; i++) s.transact("Add", tx => tx.createObject({ id: `object-${i}`, name: `Object ${i}` }));
  assert.equal(s.history.undo, 2);
  s.undo();
  assert.equal(s.canRedo, true);
  s.transact("Branch", tx => tx.createObject({ id: "object-branch", name: "Branch" }));
  assert.equal(s.canRedo, false);
});

test("explicit rollback leaves revision and history unchanged", () => {
  const s = store();
  const tx = s.beginTransaction("Cancel");
  tx.createObject({ id: "object-cancelled", name: "Cancelled" });
  tx.rollback();
  assert.equal(s.getSnapshot().revision, 0);
  assert.equal(s.getSnapshot().objects.length, 1);
  assert.equal(s.canUndo, false);
});


test("updates object and component records without leaking caller-owned data", () => {
  const s = store();
  const data = { vertices: 12, tags: ["authored"] };
  s.transact("Update records", tx => {
    tx.updateObject("object-root", { name: "Updated root", metadata: { locked: true } });
    tx.updateComponent("component-mesh", { data });
  });
  data.tags.push("mutated-after-commit");
  const scene = s.getSnapshot();
  assert.equal(scene.objects[0].name, "Updated root");
  assert.deepEqual(scene.components[0].data.tags, ["authored"]);
});

test("component deletion protects dependencies unless cascade is explicit", () => {
  const s = store();
  s.transact("Link component", tx => {
    tx.createObject({ id: "object-target", name: "Target" });
    tx.addDependency({
      id: "dep-component", from: { kind: "component", id: "component-mesh" },
      to: { kind: "object", id: "object-target" }, relation: "drives"
    });
  });
  assert.throws(() => s.transact("Unsafe component delete", tx => tx.deleteComponent("component-mesh")), /participates in dependencies/);
  s.transact("Cascade component delete", tx => tx.deleteComponent("component-mesh", { cascade: true }));
  assert.equal(s.getSnapshot().components.length, 0);
  assert.equal(s.getSnapshot().dependencies.length, 0);
});


test("reparents objects and removes dependency records by stable identifier", () => {
  const s = store();
  s.transact("Prepare hierarchy", tx => {
    tx.createObject({ id: "object-parent", name: "Parent" });
    tx.createObject({ id: "object-child", name: "Child", parentId: "object-root" });
    tx.addDependency({
      id: "dep-to-remove", from: { kind: "object", id: "object-child" },
      to: { kind: "object", id: "object-parent" }, relation: "references"
    });
  });
  s.transact("Reparent and unlink", tx => {
    tx.updateObject("object-child", { parentId: "object-parent" });
    assert.equal(tx.removeDependency("dep-to-remove"), true);
    assert.equal(tx.removeDependency("dep-to-remove"), false);
  });
  const scene = s.getSnapshot();
  assert.equal(scene.objects.find(item => item.id === "object-child").parentId, "object-parent");
  assert.equal(scene.dependencies.length, 0);
});
