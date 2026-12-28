// Provider-independent local task runner for WorldForge.
// It executes a strict geometry-only allowlist; no network, API keys, eval or shell.
import { buildSweepGeometry, buildExtrudedPolygonGeometry } from "./worldforge-reference-modeler.mjs";
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs?v=16-explicit-foliage-category";
import { buildCatFigurineGeometry } from "./worldforge-cat-figurine.mjs?v=3";
import { buildCottageGeometry } from "./worldforge-cottage.mjs?v=20261205-six-house-collection";

export const OFFLINE_TASK_SCHEMA_VERSION = 1;
export const OFFLINE_TASK_ACTIONS = Object.freeze(["build-sweep", "build-extrusion", "build-cat-figurine", "build-cottage", "audit-mesh", "audit-batch"]);

const finite = Number.isFinite;
const plainObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function createOfflineTask({ id, action, params, createdAt = Date.now() }) {
  const task = { schemaVersion: OFFLINE_TASK_SCHEMA_VERSION, id, action, params, createdAt, status: "queued", attempts: 0 };
  return validateOfflineTask(task);
}

export function validateOfflineTask(task) {
  if (!plainObject(task) || task.schemaVersion !== OFFLINE_TASK_SCHEMA_VERSION) throw new TypeError("Unsupported offline task schema.");
  if (typeof task.id !== "string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(task.id)) throw new TypeError("Invalid offline task id.");
  if (!OFFLINE_TASK_ACTIONS.includes(task.action)) throw new TypeError("Offline task action is not allowlisted.");
  if (!plainObject(task.params)) throw new TypeError("Offline task params must be an object.");
  if (!finite(task.createdAt) || task.createdAt < 0) throw new TypeError("Invalid offline task creation time.");
  if (!["queued", "running", "completed", "failed"].includes(task.status)) throw new TypeError("Invalid offline task status.");
  if (!Number.isInteger(task.attempts) || task.attempts < 0 || task.attempts > 100) throw new TypeError("Invalid offline task attempt count.");
  return task;
}

function validateMeshPayload(mesh) {
  if (!plainObject(mesh)) throw new TypeError("Mesh payload must be an object.");
  if ((!Array.isArray(mesh.positions) && !ArrayBuffer.isView(mesh.positions)) ||
      (!Array.isArray(mesh.indices) && !ArrayBuffer.isView(mesh.indices))) {
    throw new TypeError("Mesh payload requires positions and indices arrays.");
  }
  return mesh;
}

export function executeOfflineTask(task) {
  validateOfflineTask(task);
  switch (task.action) {
    case "build-sweep": {
      const geometry = buildSweepGeometry(task.params);
      return { kind: "geometry", ...geometry };
    }
    case "build-extrusion": {
      const geometry = buildExtrudedPolygonGeometry(task.params);
      return { kind: "geometry", ...geometry };
    }
    case "build-cat-figurine": {
      const parts = buildCatFigurineGeometry();
      const meshes = parts.map(part => {
        const audit = inspectTriangleGeometry(part.geometry.positions, part.geometry.indices, { expectedClosed: true });
        return {
          name: part.name, role: part.role, material: part.material,
          vertexCount: part.geometry.vertexCount, triangleCount: part.geometry.triangleCount,
          geometry: { positions: part.geometry.positions, indices: part.geometry.indices },
          audit
        };
      });
      const triangleCount = meshes.reduce((sum, mesh) => sum + mesh.triangleCount, 0);
      const invalidParts = meshes.filter(mesh => !mesh.audit.valid || !mesh.audit.closed);
      if (triangleCount > 40000) throw new RangeError("Offline cat figurine exceeds the 40K triangle budget: " + triangleCount);
      if (invalidParts.length) throw new Error("Offline cat figurine failed topology validation: " + invalidParts.map(part => part.name).join(", "));
      return { kind: "generated-model", name: "SOLO Offline Cat Figurine", provider: "local-geometry", providerIndependent: true, partCount: parts.length, triangleCount, meshes };
    }
    case "build-cottage": {
      const model = buildCottageGeometry({ quality: task.params.quality === "standard" ? "standard" : "high" });
      const meshes = model.meshes.map(part => {
        const audit = inspectTriangleGeometry(part.geometry.positions, part.geometry.indices, { expectedClosed: true });
        return { ...part, vertexCount: part.geometry.vertexCount, triangleCount: part.geometry.triangleCount, audit };
      });
      const triangleCount = meshes.reduce((sum, mesh) => sum + mesh.triangleCount, 0);
      const invalidParts = meshes.filter(mesh => !mesh.audit.valid || !mesh.audit.closed);
      if (meshes.length < 80) throw new Error("Cottage architecture is incomplete: fewer than 80 authored components.");
      if (triangleCount > 50000) throw new RangeError("Cottage exceeds the 50K triangle mobile budget: " + triangleCount);
      if (invalidParts.length) throw new Error("Cottage topology failed: " + invalidParts.map(part => part.name).join(", "));
      return { ...model, meshes, triangleCount, partCount: meshes.length, invalidParts: 0, allPartsClosed: true };
    }
    case "audit-mesh": {
      const mesh = validateMeshPayload(task.params);
      return { kind: "mesh-audit", name: String(mesh.name || "mesh"), ...inspectTriangleGeometry(mesh.positions, mesh.indices, { expectedClosed: Boolean(mesh.expectedClosed) }) };
    }
    case "audit-batch": {
      if (!Array.isArray(task.params.meshes) || !task.params.meshes.length || task.params.meshes.length > 512) {
        throw new RangeError("Audit batch must contain between 1 and 512 meshes.");
      }
      const meshes = task.params.meshes.map(mesh => {
        const value = validateMeshPayload(mesh);
        return { name: String(value.name || "mesh"), ...inspectTriangleGeometry(value.positions, value.indices, { expectedClosed: Boolean(value.expectedClosed) }) };
      });
      return {
        kind: "mesh-audit-batch",
        meshCount: meshes.length,
        invalidMeshes: meshes.filter(mesh => !mesh.valid).length,
        openMeshes: meshes.filter(mesh => !mesh.closed).length,
        triangleCount: meshes.reduce((sum, mesh) => sum + mesh.triangleCount, 0),
        meshes
      };
    }
    default:
      throw new TypeError("Offline task action is not allowlisted.");
  }
}

export function createOfflineTaskQueue(store, { clock = () => Date.now(), leaseMs = 120000 } = {}) {
  for (const method of ["getAll", "get", "put", "delete"]) {
    if (typeof store?.[method] !== "function") throw new TypeError("Offline task store is missing " + method + "().");
  }
  if (!Number.isFinite(leaseMs) || leaseMs < 1000) throw new RangeError("Offline task lease must be at least one second.");
  let running = false;

  return {
    async enqueue(input) {
      const task = validateOfflineTask({ ...input, status: "queued", attempts: Number(input.attempts || 0) });
      const existing = await store.get(task.id);
      if (existing) {
        if (existing.action !== task.action || JSON.stringify(existing.params) !== JSON.stringify(task.params)) {
          throw new Error("Offline task id already exists with different contents.");
        }
        return existing;
      }
      await store.put(task);
      return task;
    },

    async recoverInterrupted() {
      const now = clock(), tasks = await store.getAll(), recovered = [];
      for (const task of tasks) {
        if (task.status !== "running") continue;
        const leaseUntil = Number(task.leaseUntil ?? ((task.startedAt || 0) + leaseMs));
        if (now < leaseUntil) continue;
        const next = { ...task, status: "queued", leaseUntil: undefined, recoveredAt: now, lastError: "Recovered after an expired local task lease." };
        await store.put(next);
        recovered.push(next.id);
      }
      return recovered;
    },

    async runNext() {
      if (running) throw new Error("Offline task queue is already executing a task.");
      running = true;
      try {
        const now = clock();
        let started;
        if (typeof store.claimNext === "function") {
          // IndexedDB read/write transaction claims a task atomically across tabs.
          started = await store.claimNext(now, leaseMs);
        } else {
          const tasks = (await store.getAll()).filter(task => task.status === "queued").sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
          const task = tasks[0];
          if (task) {
            started = { ...task, status: "running", attempts: task.attempts + 1, startedAt: now, leaseUntil: now + leaseMs };
            await store.put(started);
          }
        }
        if (!started) return null;
        try {
          const result = executeOfflineTask(started);
          const completed = { ...started, status: "completed", completedAt: clock(), leaseUntil: undefined, result };
          await store.put(completed);
          return completed;
        } catch (error) {
          const failed = { ...started, status: "failed", completedAt: clock(), leaseUntil: undefined, lastError: String(error?.message || error).slice(0, 1200) };
          await store.put(failed);
          return failed;
        }
      } finally {
        running = false;
      }
    },

    async retry(id) {
      const task = await store.get(id);
      if (!task) throw new Error("Offline task not found.");
      if (task.status !== "failed") throw new Error("Only failed offline tasks can be retried.");
      const queued = { ...task, status: "queued", leaseUntil: undefined, lastError: undefined, result: undefined };
      await store.put(queued);
      return queued;
    },

    async snapshot() {
      return (await store.getAll()).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    }
  };
}

export async function createIndexedDbOfflineTaskStore({
  indexedDBImpl = globalThis.indexedDB,
  databaseName = "solo-worldforge-offline",
  storeName = "tasks"
} = {}) {
  if (!indexedDBImpl?.open) throw new Error("IndexedDB is unavailable in this browser.");
  const db = await new Promise((resolve, reject) => {
    const request = indexedDBImpl.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) database.createObjectStore(storeName, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open offline task database."));
  });
  const transaction = (mode, action) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    let value;
    try { value = action(tx.objectStore(storeName)); }
    catch (error) { reject(error); return; }
    tx.oncomplete = () => resolve(value?.result);
    tx.onerror = () => reject(tx.error || new Error("Offline task database transaction failed."));
    tx.onabort = () => reject(tx.error || new Error("Offline task database transaction aborted."));
  });
  return {
    getAll: () => transaction("readonly", objectStore => objectStore.getAll()),
    get: id => transaction("readonly", objectStore => objectStore.get(id)),
    put: task => transaction("readwrite", objectStore => objectStore.put(task)),
    delete: id => transaction("readwrite", objectStore => objectStore.delete(id)),
    claimNext: (now, leaseMs) => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite"), objectStore = tx.objectStore(storeName);
      let claimed = null;
      const request = objectStore.getAll();
      request.onsuccess = () => {
        const task = (request.result || []).filter(item => item.status === "queued")
          .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))[0];
        if (!task) return;
        claimed = { ...task, status: "running", attempts: task.attempts + 1, startedAt: now, leaseUntil: now + leaseMs };
        objectStore.put(claimed);
      };
      request.onerror = () => reject(request.error || new Error("Could not claim an offline task."));
      tx.oncomplete = () => resolve(claimed);
      tx.onerror = () => reject(tx.error || new Error("Offline task claim transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("Offline task claim transaction aborted."));
    }),
    close: () => db.close()
  };
}
