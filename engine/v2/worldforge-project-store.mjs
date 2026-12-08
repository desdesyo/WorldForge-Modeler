// Persistent project documents for the blue WorldForge modeler.
// Mesh data is stored as a GLB Blob in IndexedDB; metadata stays editable and versioned.
export const WORLDFORGE_PROJECT_SCHEMA_VERSION = 1;
const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
const validAsset = value => typeof Blob !== "undefined" && value instanceof Blob ||
  value instanceof ArrayBuffer || ArrayBuffer.isView(value);

export function createWorldForgeProject({
  id, name, modelId = "untitled", asset, metadata = {},
  createdAt = Date.now(), updatedAt = createdAt
}) {
  return validateWorldForgeProject({
    schemaVersion: WORLDFORGE_PROJECT_SCHEMA_VERSION,
    id, name, modelId, asset, metadata, createdAt, updatedAt
  });
}

export function validateWorldForgeProject(project) {
  if (!plain(project) || project.schemaVersion !== WORLDFORGE_PROJECT_SCHEMA_VERSION) {
    throw new TypeError("Unsupported WorldForge project document.");
  }
  if (typeof project.id !== "string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(project.id)) {
    throw new TypeError("Invalid WorldForge project id.");
  }
  if (typeof project.name !== "string" || !project.name.trim() || project.name.trim().length > 100) {
    throw new TypeError("Project name must contain 1–100 characters.");
  }
  if (typeof project.modelId !== "string" || !project.modelId.trim() || project.modelId.length > 160) {
    throw new TypeError("Invalid WorldForge model id.");
  }
  if (!validAsset(project.asset)) throw new TypeError("Project requires a GLB Blob or binary asset.");
  const byteLength = project.asset.size ?? project.asset.byteLength;
  if (!Number.isFinite(byteLength) || byteLength < 1 || byteLength > 250 * 1024 * 1024) {
    throw new RangeError("Project asset must be between 1 byte and 250 MB.");
  }
  if (!plain(project.metadata)) throw new TypeError("Project metadata must be a plain object.");
  let metadataBytes;
  try { metadataBytes = new TextEncoder().encode(JSON.stringify(project.metadata)).length; }
  catch { throw new TypeError("Project metadata must be JSON-serializable."); }
  if (metadataBytes > 64 * 1024) throw new RangeError("Project metadata exceeds 64 KB.");
  if (!Number.isFinite(project.createdAt) || !Number.isFinite(project.updatedAt) ||
      project.createdAt < 0 || project.updatedAt < project.createdAt) {
    throw new RangeError("Invalid WorldForge project timestamps.");
  }
  return project;
}

export async function createIndexedDbWorldForgeProjectStore({
  indexedDBImpl = globalThis.indexedDB,
  databaseName = "solo-worldforge-projects",
  storeName = "projects"
} = {}) {
  if (!indexedDBImpl?.open) throw new Error("IndexedDB is unavailable; project saving cannot be persistent.");
  const db = await new Promise((resolve, reject) => {
    const request = indexedDBImpl.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        const store = database.createObjectStore(storeName, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open WorldForge project database."));
  });
  const transact = (mode, action) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    let request;
    try { request = action(tx.objectStore(storeName)); }
    catch (error) { reject(error); return; }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error || new Error("WorldForge project transaction failed."));
    tx.onabort = () => reject(tx.error || new Error("WorldForge project transaction aborted."));
  });
  return {
    get: id => transact("readonly", store => store.get(id)),
    list: async () => (await transact("readonly", store => store.getAll()))
      .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name)),
    save: project => {
      validateWorldForgeProject(project);
      return transact("readwrite", store => store.put(project));
    },
    delete: id => transact("readwrite", store => store.delete(id)),
    close: () => db.close()
  };
}

export function createMemoryWorldForgeProjectStore() {
  const projects = new Map();
  let closed = false;
  const assertOpen = () => { if (closed) throw new Error("WorldForge project store is closed."); };
  return {
    async get(id) { assertOpen(); return projects.get(id) || null; },
    async list() { assertOpen(); return [...projects.values()].sort((a,b)=>b.updatedAt-a.updatedAt); },
    async save(project) { assertOpen(); validateWorldForgeProject(project); projects.set(project.id, project); return project; },
    async delete(id) { assertOpen(); return projects.delete(id); },
    close() { closed = true; }
  };
}
