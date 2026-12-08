import test from "node:test";
import assert from "node:assert/strict";
import {
  createOfflineTask, validateOfflineTask, executeOfflineTask, createOfflineTaskQueue,
  OFFLINE_TASK_ACTIONS
} from "./worldforge-offline-agent.mjs";

function memoryStore() {
  const records = new Map();
  return {
    async getAll() { return [...records.values()].map(value => structuredClone(value)); },
    async get(id) { const value = records.get(id); return value ? structuredClone(value) : null; },
    async put(value) { records.set(value.id, structuredClone(value)); },
    async delete(id) { records.delete(id); },
    async claimNext(now, leaseMs) {
      const task = [...records.values()].filter(value => value.status === "queued").sort((a,b) => a.createdAt-b.createdAt || a.id.localeCompare(b.id))[0];
      if (!task) return null;
      const claimed = { ...task, status: "running", attempts: task.attempts + 1, startedAt: now, leaseUntil: now + leaseMs };
      records.set(claimed.id, structuredClone(claimed));
      return structuredClone(claimed);
    }
  };
}

test("offline task contract is strict and contains no arbitrary execution action", () => {
  assert.deepEqual(OFFLINE_TASK_ACTIONS, ["build-sweep", "build-extrusion", "build-cat-figurine", "build-cottage", "audit-mesh", "audit-batch"]);
  const task = createOfflineTask({ id: "audit-1", action: "audit-mesh", params: { positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }, createdAt: 10 });
  assert.equal(validateOfflineTask(task), task);
  assert.throws(() => createOfflineTask({ id: "bad", action: "shell", params: { command: "whoami" } }), /not allowlisted/);
  assert.throws(() => validateOfflineTask({ ...task, id: "../escape" }), /Invalid offline task id/);
});

test("offline sweep geometry is built locally with bounded triangle output", () => {
  const result = executeOfflineTask(createOfflineTask({
    id: "sweep-1", action: "build-sweep",
    params: { points: [{x:0,y:0,z:0},{x:0,y:1,z:0},{x:1,y:2,z:0}], radius: .08, radialSegments: 8, curveSegments: 4, maxTriangles: 3000 }
  }));
  assert.equal(result.kind, "geometry");
  assert.ok(result.triangleCount > 0 && result.triangleCount <= 3000);
  assert.equal(result.positions.length, result.vertexCount * 3);
});

test("offline extrusion rejects invalid outlines and creates indexed geometry", () => {
  const result = executeOfflineTask(createOfflineTask({
    id: "extrude-1", action: "build-extrusion",
    params: { points: [{x:0,y:0},{x:2,y:0},{x:2,y:1},{x:0,y:1}], depth: .2, maxTriangles: 100 }
  }));
  assert.equal(result.kind, "geometry");
  assert.equal(result.triangleCount, 12);
  assert.throws(() => executeOfflineTask(createOfflineTask({
    id: "bad-extrude", action: "build-extrusion",
    params: { points: [{x:0,y:0},{x:2,y:2},{x:0,y:2},{x:2,y:0}], depth: .2 }
  })), /area is zero|simple non-self-intersecting/);
});

test("offline task runner builds and validates the cat figurine without an external 3D provider", () => {
  const result = executeOfflineTask(createOfflineTask({ id: "cat-1", action: "build-cat-figurine", params: {} }));
  assert.equal(result.kind, "generated-model");
  assert.equal(result.providerIndependent, true);
  assert.ok(result.partCount >= 25);
  assert.ok(result.triangleCount > 5000 && result.triangleCount <= 40000);
  assert.equal(result.invalidParts, undefined);
  assert.ok(result.meshes.every(mesh => mesh.audit.valid && mesh.audit.closed), "all generated components must pass closed topology checks");
});


test("WorldForge native cottage generator creates detailed closed architectural components offline", () => {
  const result = executeOfflineTask(createOfflineTask({ id: "cottage-1", action: "build-cottage", params: { quality: "high" } }));
  assert.equal(result.kind, "generated-model");
  assert.equal(result.provider, "worldforge-native-parametric-architecture");
  assert.equal(result.providerIndependent, true);
  assert.ok(result.partCount >= 80, "cottage must contain authored architectural detail, not a primitive blockout");
  assert.ok(result.triangleCount > 1000 && result.triangleCount <= 50000);
  assert.equal(result.invalidParts, 0);
  assert.equal(result.allPartsClosed, true);
  assert.ok(result.meshes.some(mesh => mesh.detail === "garage-door-panel"));
  assert.ok(result.meshes.some(mesh => mesh.detail === "roof-plane"));
  assert.ok(result.meshes.some(mesh => mesh.detail === "glazing"));
  assert.ok(result.meshes.every(mesh => mesh.audit.valid && mesh.audit.closed), "all architectural components must pass closed topology checks");
});

test("offline mesh audit reports malformed and open geometry without a provider", () => {
  const result = executeOfflineTask(createOfflineTask({
    id: "audit-open", action: "audit-mesh",
    params: { name: "open triangle", positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }
  }));
  assert.equal(result.valid, true);
  assert.equal(result.closed, false);
  assert.equal(result.boundaryEdges, 3);
  const malformed = executeOfflineTask(createOfflineTask({
    id: "audit-bad", action: "audit-mesh",
    params: { positions: [0,0,0], indices: [0,1,2] }
  }));
  assert.equal(malformed.valid, false);
  assert.equal(malformed.invalidIndices, 1);
});

test("offline queue persists, resumes interrupted tasks and completes in FIFO order", async () => {
  const store = memoryStore();
  let now = 100;
  const queue = createOfflineTaskQueue(store, { clock: () => ++now });
  await queue.enqueue(createOfflineTask({ id: "later", action: "audit-mesh", params: { positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }, createdAt: 20 }));
  await queue.enqueue(createOfflineTask({ id: "first", action: "audit-mesh", params: { positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }, createdAt: 10 }));
  const first = await queue.runNext();
  assert.equal(first.id, "first");
  assert.equal(first.status, "completed");
  assert.equal(first.attempts, 1);
  await store.put({ ...first, id: "interrupted", status: "running", startedAt: 0, leaseUntil: 0, result: undefined });
  assert.deepEqual(await queue.recoverInterrupted(), ["interrupted"]);
  const second = await queue.runNext();
  assert.equal(second.id, "interrupted");
  assert.equal(second.status, "completed");
  assert.equal((await queue.snapshot()).filter(task => task.status === "queued").length, 1);
});

test("active task leases are not stolen and concurrent tabs cannot claim the same queued task", async () => {
  const store = memoryStore();
  const active = createOfflineTask({ id: "active", action: "audit-mesh", params: { positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }, createdAt: 1 });
  await store.put({ ...active, status: "running", startedAt: 1000, leaseUntil: 121000 });
  const queue = createOfflineTaskQueue(store, { clock: () => 2000 });
  assert.deepEqual(await queue.recoverInterrupted(), []);
  assert.equal(await queue.runNext(), null);

  const shared = memoryStore();
  await shared.put(createOfflineTask({ id: "single", action: "audit-mesh", params: { positions: [0,0,0,1,0,0,0,1,0], indices: [0,1,2] }, createdAt: 1 }));
  const a = createOfflineTaskQueue(shared, { clock: () => 3000 });
  const b = createOfflineTaskQueue(shared, { clock: () => 3001 });
  const results = await Promise.all([a.runNext(), b.runNext()]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(results.filter(Boolean)[0].status, "completed");
});

test("failed local task can be explicitly retried; duplicate IDs cannot mutate queued work", async () => {
  const store = memoryStore();
  const queue = createOfflineTaskQueue(store, { clock: () => 200 });
  const bad = createOfflineTask({ id: "bad-task", action: "build-extrusion", params: { points: [{x:0,y:0}], depth: 1 } });
  await queue.enqueue(bad);
  const failed = await queue.runNext();
  assert.equal(failed.status, "failed");
  assert.equal(failed.attempts, 1);
  await assert.rejects(queue.enqueue(createOfflineTask({ id: "bad-task", action: "build-sweep", params: { points: [{x:0,y:0,z:0},{x:0,y:1,z:0}] } })), /different contents/);
  const retry = await queue.retry("bad-task");
  assert.equal(retry.status, "queued");
  assert.equal(retry.attempts, 1);
});
