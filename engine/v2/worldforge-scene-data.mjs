// Unified, transactional scene data model for WorldForge.
// Pure data only: no Babylon objects, DOM state, network calls or procedural geometry.
export const WORLDFORGE_SCENE_DATA_VERSION = "1.0.0";
export const WORLDFORGE_SCENE_SCHEMA_VERSION = 1;

const plain = value => value !== null && typeof value === "object" &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const validId = value => typeof value === "string" && /^[a-zA-Z0-9._:-]{1,120}$/.test(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function assertJsonValue(value, path = "value", seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError(`${path} must contain only finite numbers.`);
    return;
  }
  if (typeof value !== "object" || Array.isArray(value) || !plain(value)) {
    if (Array.isArray(value)) {
      if (seen.has(value)) throw new TypeError(`${path} cannot contain circular data.`);
      seen.add(value);
      for (let i = 0; i < value.length; i++) assertJsonValue(value[i], `${path}[${i}]`, seen);
      seen.delete(value);
      return;
    }
    throw new TypeError(`${path} must contain JSON-compatible data.`);
  }
  if (seen.has(value)) throw new TypeError(`${path} cannot contain circular data.`);
  seen.add(value);
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) throw new TypeError(`${path}.${key} cannot be undefined.`);
    assertJsonValue(item, `${path}.${key}`, seen);
  }
  seen.delete(value);
}

function cloneJson(value, label = "value") {
  assertJsonValue(value, label);
  return JSON.parse(JSON.stringify(value));
}
const cloneScene = scene => cloneJson(scene, "scene");
const nodeKey = node => `${node.kind}:${node.id}`;

function assertId(id, label) {
  if (!validId(id)) throw new TypeError(`${label} must be a stable 1–120 character identifier.`);
}
function assertName(name, label) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 160) {
    throw new TypeError(`${label} must contain 1–160 characters.`);
  }
}
function assertRecord(record, label) {
  if (!plain(record)) throw new TypeError(`${label} must be a plain object.`);
}
function endpointExists(scene, endpoint) {
  if (!plain(endpoint) || !["object", "component"].includes(endpoint.kind) || !validId(endpoint.id)) return false;
  return endpoint.kind === "object"
    ? scene.objects.some(item => item.id === endpoint.id)
    : scene.components.some(item => item.id === endpoint.id);
}

export function validateWorldForgeScene(scene) {
  assertRecord(scene, "Scene");
  if (scene.schemaVersion !== WORLDFORGE_SCENE_SCHEMA_VERSION) throw new TypeError("Unsupported WorldForge scene schema.");
  assertId(scene.id, "Scene id");
  assertName(scene.name, "Scene name");
  if (!Number.isSafeInteger(scene.revision) || scene.revision < 0) throw new RangeError("Scene revision must be a non-negative safe integer.");
  if (!Number.isFinite(scene.createdAt) || !Number.isFinite(scene.updatedAt) ||
      scene.createdAt < 0 || scene.updatedAt < scene.createdAt) throw new RangeError("Invalid scene timestamps.");
  for (const key of ["objects", "components", "dependencies"]) {
    if (!Array.isArray(scene[key])) throw new TypeError(`Scene ${key} must be an array.`);
  }

  const ids = new Set();
  const registerId = (id, label) => {
    assertId(id, label);
    if (ids.has(id)) throw new TypeError(`Duplicate scene identifier: ${id}.`);
    ids.add(id);
  };
  const objects = new Map();
  for (const object of scene.objects) {
    assertRecord(object, "Scene object");
    registerId(object.id, "Object id");
    assertName(object.name, "Object name");
    if (object.parentId !== null && !validId(object.parentId)) throw new TypeError("Object parentId must be null or a valid identifier.");
    assertRecord(object.metadata, "Object metadata");
    assertJsonValue(object.metadata, "Object metadata");
    objects.set(object.id, object);
  }
  for (const object of scene.objects) {
    if (object.parentId !== null && !objects.has(object.parentId)) throw new TypeError(`Object ${object.id} references a missing parent.`);
    if (object.parentId === object.id) throw new TypeError("An object cannot parent itself.");
  }
  const parentState = new Map();
  const visitParent = id => {
    const state = parentState.get(id) || 0;
    if (state === 1) throw new TypeError("Scene object hierarchy contains a cycle.");
    if (state === 2) return;
    parentState.set(id, 1);
    const parentId = objects.get(id).parentId;
    if (parentId !== null) visitParent(parentId);
    parentState.set(id, 2);
  };
  for (const id of objects.keys()) visitParent(id);

  const components = new Map();
  for (const component of scene.components) {
    assertRecord(component, "Scene component");
    registerId(component.id, "Component id");
    if (!objects.has(component.objectId)) throw new TypeError(`Component ${component.id} references a missing object.`);
    if (typeof component.type !== "string" || !/^[a-zA-Z][a-zA-Z0-9._:-]{0,79}$/.test(component.type)) {
      throw new TypeError("Component type must be a stable type key.");
    }
    assertRecord(component.data, "Component data");
    assertJsonValue(component.data, "Component data");
    components.set(component.id, component);
  }

  const dependencies = new Map();
  for (const dependency of scene.dependencies) {
    assertRecord(dependency, "Scene dependency");
    registerId(dependency.id, "Dependency id");
    if (!endpointExists(scene, dependency.from) || !endpointExists(scene, dependency.to)) {
      throw new TypeError(`Dependency ${dependency.id} references a missing scene entity.`);
    }
    if (nodeKey(dependency.from) === nodeKey(dependency.to)) throw new TypeError("A scene entity cannot depend on itself.");
    if (typeof dependency.relation !== "string" || !/^[a-z][a-z0-9._:-]{0,79}$/.test(dependency.relation)) {
      throw new TypeError("Dependency relation must be a stable relation key.");
    }
    dependencies.set(dependency.id, dependency);
  }
  const graph = new Map();
  for (const dependency of scene.dependencies) {
    const from = nodeKey(dependency.from), to = nodeKey(dependency.to);
    if (!graph.has(from)) graph.set(from, []);
    graph.get(from).push(to);
  }
  const dependencyState = new Map();
  const visitDependency = key => {
    const state = dependencyState.get(key) || 0;
    if (state === 1) throw new TypeError("Scene dependency graph contains a cycle.");
    if (state === 2) return;
    dependencyState.set(key, 1);
    for (const next of graph.get(key) || []) visitDependency(next);
    dependencyState.set(key, 2);
  };
  for (const key of graph.keys()) visitDependency(key);

  return true;
}

export function createWorldForgeScene({
  id, name, objects = [], components = [], dependencies = [],
  createdAt = Date.now(), updatedAt = createdAt, revision = 0
} = {}) {
  const scene = cloneJson({
    schemaVersion: WORLDFORGE_SCENE_SCHEMA_VERSION, id, name,
    revision, createdAt, updatedAt, objects, components, dependencies
  }, "scene");
  validateWorldForgeScene(scene);
  return scene;
}

function patchRecord(record, patch, allowed, label) {
  assertRecord(patch, `${label} patch`);
  for (const key of Object.keys(patch)) {
    if (!allowed.includes(key)) throw new TypeError(`Unsupported ${label} field: ${key}.`);
  }
  return { ...record, ...cloneJson(patch, `${label} patch`) };
}

export function createWorldForgeSceneStore(initialScene, {
  historyLimit = 100, now = () => Date.now()
} = {}) {
  validateWorldForgeScene(initialScene);
  if (!Number.isSafeInteger(historyLimit) || historyLimit < 1 || historyLimit > 10000) {
    throw new RangeError("historyLimit must be an integer between 1 and 10000.");
  }
  if (typeof now !== "function") throw new TypeError("now must be a function.");
  let current = cloneScene(initialScene);
  const undoStack = [], redoStack = [], listeners = new Set();

  const snapshot = () => cloneScene(current);
  const emit = () => {
    const value = snapshot();
    for (const listener of listeners) {
      try { listener(value); } catch { /* Observers cannot invalidate a committed transaction. */ }
    }
  };
  const remember = (stack, scene) => {
    stack.push(cloneScene(scene));
    if (stack.length > historyLimit) stack.splice(0, stack.length - historyLimit);
  };
  const ensureEndpoint = endpoint => {
    if (!endpointExists(current, endpoint)) throw new TypeError("Dependency endpoint does not exist in the scene.");
  };

  function beginTransaction(label = "Edit scene") {
    if (typeof label !== "string" || !label.trim() || label.length > 160) throw new TypeError("Transaction label must contain 1–160 characters.");
    const baseRevision = current.revision;
    const draft = cloneScene(current);
    let active = true;
    const ensureActive = () => { if (!active) throw new Error("Scene transaction is no longer active."); };
    const objectById = id => draft.objects.find(item => item.id === id);
    const componentById = id => draft.components.find(item => item.id === id);
    const tx = {
      label,
      get active() { return active; },
      createObject({ id, name, parentId = null, metadata = {} } = {}) {
        ensureActive();
        const object = cloneJson({ id, name, parentId, metadata }, "object");
        draft.objects.push(object);
        return cloneJson(object);
      },
      updateObject(id, patch) {
        ensureActive();
        const index = draft.objects.findIndex(item => item.id === id);
        if (index < 0) throw new Error(`Unknown scene object: ${id}.`);
        draft.objects[index] = patchRecord(draft.objects[index], patch, ["name", "parentId", "metadata"], "object");
        return cloneJson(draft.objects[index]);
      },
      deleteObject(id, { cascade = false } = {}) {
        ensureActive();
        if (!objectById(id)) throw new Error(`Unknown scene object: ${id}.`);
        const remove = new Set([id]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const object of draft.objects) if (object.parentId && remove.has(object.parentId) && !remove.has(object.id)) {
            if (!cascade) throw new Error("Object has child objects; use cascade deletion explicitly.");
            remove.add(object.id); changed = true;
          }
        }
        const componentIds = draft.components.filter(item => remove.has(item.objectId)).map(item => item.id);
        if (!cascade && componentIds.length) throw new Error("Object has components; use cascade deletion explicitly.");
        const removedNodes = new Set([...remove].map(value => `object:${value}`).concat(componentIds.map(value => `component:${value}`)));
        const linked = draft.dependencies.some(item => removedNodes.has(nodeKey(item.from)) || removedNodes.has(nodeKey(item.to)));
        if (linked && !cascade) throw new Error("Object participates in dependencies; use cascade deletion explicitly.");
        draft.objects = draft.objects.filter(item => !remove.has(item.id));
        draft.components = draft.components.filter(item => !remove.has(item.objectId));
        draft.dependencies = draft.dependencies.filter(item => !removedNodes.has(nodeKey(item.from)) && !removedNodes.has(nodeKey(item.to)));
        return { objects: remove.size, components: componentIds.length };
      },
      createComponent({ id, objectId, type, data = {} } = {}) {
        ensureActive();
        const component = cloneJson({ id, objectId, type, data }, "component");
        draft.components.push(component);
        return cloneJson(component);
      },
      updateComponent(id, patch) {
        ensureActive();
        const index = draft.components.findIndex(item => item.id === id);
        if (index < 0) throw new Error(`Unknown scene component: ${id}.`);
        draft.components[index] = patchRecord(draft.components[index], patch, ["objectId", "type", "data"], "component");
        return cloneJson(draft.components[index]);
      },
      deleteComponent(id, { cascade = false } = {}) {
        ensureActive();
        if (!componentById(id)) throw new Error(`Unknown scene component: ${id}.`);
        const linked = draft.dependencies.some(item => nodeKey(item.from) === `component:${id}` || nodeKey(item.to) === `component:${id}`);
        if (linked && !cascade) throw new Error("Component participates in dependencies; use cascade deletion explicitly.");
        draft.components = draft.components.filter(item => item.id !== id);
        if (cascade) draft.dependencies = draft.dependencies.filter(item => nodeKey(item.from) !== `component:${id}` && nodeKey(item.to) !== `component:${id}`);
        return true;
      },
      addDependency({ id, from, to, relation = "reference" } = {}) {
        ensureActive();
        const dependency = cloneJson({ id, from, to, relation }, "dependency");
        draft.dependencies.push(dependency);
        return cloneJson(dependency);
      },
      removeDependency(id) {
        ensureActive();
        const before = draft.dependencies.length;
        draft.dependencies = draft.dependencies.filter(item => item.id !== id);
        return draft.dependencies.length !== before;
      },
      preview() {
        ensureActive();
        const candidate = cloneScene(draft);
        candidate.revision = baseRevision + 1;
        candidate.updatedAt = Math.max(candidate.createdAt, now());
        validateWorldForgeScene(candidate);
        return candidate;
      },
      commit() {
        ensureActive();
        if (current.revision !== baseRevision) throw new Error("Scene transaction conflict: the scene changed after this transaction began.");
        const candidate = tx.preview();
        remember(undoStack, current);
        current = candidate;
        redoStack.length = 0;
        active = false;
        emit();
        return snapshot();
      },
      rollback() {
        ensureActive();
        active = false;
        return snapshot();
      }
    };
    return tx;
  }

  return {
    getSnapshot: snapshot,
    get canUndo() { return undoStack.length > 0; },
    get canRedo() { return redoStack.length > 0; },
    get history() { return { undo: undoStack.length, redo: redoStack.length, limit: historyLimit }; },
    beginTransaction,
    transact(label, mutate) {
      if (typeof mutate !== "function") throw new TypeError("Transaction mutator must be a function.");
      const tx = beginTransaction(label);
      try {
        const result = mutate(tx);
        const scene = tx.commit();
        return { result, scene };
      } catch (error) {
        if (tx.active) tx.rollback();
        throw error;
      }
    },
    undo() {
      if (!undoStack.length) return false;
      remember(redoStack, current);
      const previous = undoStack.pop();
      previous.revision = current.revision + 1;
      previous.updatedAt = Math.max(previous.createdAt, now());
      current = previous;
      emit();
      return snapshot();
    },
    redo() {
      if (!redoStack.length) return false;
      remember(undoStack, current);
      const next = redoStack.pop();
      next.revision = current.revision + 1;
      next.updatedAt = Math.max(next.createdAt, now());
      current = next;
      emit();
      return snapshot();
    },
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Scene listener must be a function.");
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
