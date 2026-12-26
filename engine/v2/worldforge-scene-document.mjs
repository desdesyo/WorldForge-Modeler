// Stable scene graph, component identity, dependency validation and transactional history.
// This document stores authoring structure only; geometry remains owned by typed modeler commands.
export const WORLDFORGE_SCENE_SCHEMA = "solo.worldforge.scene/v1";
export const WORLDFORGE_SCENE_VERSION = 1;

const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
const finite = Number.isFinite;
const clone = value => structuredClone(value);
const idPattern = /^[a-zA-Z0-9._:-]{1,160}$/;
const axes = ["x", "y", "z"];

function requireId(value, label) {
  if (typeof value !== "string" || !idPattern.test(value)) throw new TypeError(label + " must be a stable non-empty ID.");
  return value;
}
function normalizeTransform(value = {}) {
  if (!plain(value)) throw new TypeError("Object transform must be an object.");
  const vector = (input, fallback, label) => {
    const source = input ?? fallback;
    if (!plain(source) || !axes.every(axis => finite(source[axis]))) throw new TypeError(label + " must contain finite XYZ values.");
    return Object.fromEntries(axes.map(axis => [axis, source[axis]]));
  };
  const transform = {
    position: vector(value.position, { x: 0, y: 0, z: 0 }, "position"),
    rotation: vector(value.rotation, { x: 0, y: 0, z: 0 }, "rotation"),
    scale: vector(value.scale, { x: 1, y: 1, z: 1 }, "scale")
  };
  if (axes.some(axis => transform.scale[axis] === 0)) throw new RangeError("Object scale components cannot be zero.");
  return transform;
}

export function validateWorldForgeSceneDocument(document) {
  if (!plain(document) || document.schema !== WORLDFORGE_SCENE_SCHEMA || document.version !== WORLDFORGE_SCENE_VERSION) {
    throw new TypeError("Unsupported WorldForge scene document.");
  }
  requireId(document.modelId, "modelId");
  if (!Number.isInteger(document.revision) || document.revision < 1) throw new RangeError("Scene revision must be a positive integer.");
  if (!Array.isArray(document.objects) || !Array.isArray(document.components) || !Array.isArray(document.dependencies)) {
    throw new TypeError("Scene objects, components and dependencies must be arrays.");
  }
  const objects = new Map();
  for (const object of document.objects) {
    if (!plain(object)) throw new TypeError("Scene object must be an object.");
    requireId(object.id, "object.id");
    if (objects.has(object.id)) throw new RangeError("Duplicate scene object ID: " + object.id);
    if (typeof object.name !== "string" || !object.name.trim() || object.name.length > 160) throw new TypeError("Scene object name must contain 1–160 characters.");
    if (object.parentId !== null) requireId(object.parentId, "object.parentId");
    normalizeTransform(object.transform);
    if (!Array.isArray(object.componentIds) || object.componentIds.some(id => typeof id !== "string")) throw new TypeError("Object componentIds must be an array of IDs.");
    if (new Set(object.componentIds).size !== object.componentIds.length) throw new RangeError("Object componentIds must be unique.");
    objects.set(object.id, object);
  }
  for (const object of objects.values()) {
    if (object.parentId !== null && !objects.has(object.parentId)) throw new RangeError("Missing parent object " + object.parentId + " for " + object.id + ".");
    const visited = new Set([object.id]);
    let parentId = object.parentId;
    while (parentId !== null) {
      if (visited.has(parentId)) throw new RangeError("Scene object hierarchy contains a cycle at " + parentId + ".");
      visited.add(parentId);
      parentId = objects.get(parentId)?.parentId ?? null;
    }
  }
  const components = new Map();
  const attachedMeshes = new Set();
  for (const component of document.components) {
    if (!plain(component)) throw new TypeError("Scene component must be an object.");
    requireId(component.id, "component.id");
    if (objects.has(component.id) || components.has(component.id)) throw new RangeError("Duplicate scene entity ID: " + component.id);
    requireId(component.objectId, "component.objectId");
    if (!objects.has(component.objectId)) throw new RangeError("Component " + component.id + " references missing object " + component.objectId + ".");
    if (typeof component.type !== "string" || !component.type.trim()) throw new TypeError("Component type is required.");
    if (component.type === "mesh") {
      if (typeof component.meshName !== "string" || !component.meshName.trim()) throw new TypeError("Mesh component requires an exact meshName.");
      if (attachedMeshes.has(component.meshName)) throw new RangeError("Mesh is already attached to another scene component: " + component.meshName);
      attachedMeshes.add(component.meshName);
    }
    if (component.metadata !== undefined && !plain(component.metadata)) throw new TypeError("Component metadata must be a plain object.");
    components.set(component.id, component);
  }
  for (const object of objects.values()) {
    const actual = document.components.filter(component => component.objectId === object.id).map(component => component.id).sort();
    const listed = [...object.componentIds].sort();
    if (actual.length !== listed.length || actual.some((id, index) => id !== listed[index])) {
      throw new Error("Object/component ownership mismatch for " + object.id + ".");
    }
  }
  const entityIds = new Set([...objects.keys(), ...components.keys()]);
  const dependencyIds = new Set();
  const graph = new Map([...entityIds].map(id => [id, []]));
  for (const dependency of document.dependencies) {
    if (!plain(dependency)) throw new TypeError("Scene dependency must be an object.");
    requireId(dependency.id, "dependency.id");
    if (dependencyIds.has(dependency.id)) throw new RangeError("Duplicate dependency ID: " + dependency.id);
    dependencyIds.add(dependency.id);
    requireId(dependency.from, "dependency.from");
    requireId(dependency.to, "dependency.to");
    if (!entityIds.has(dependency.from) || !entityIds.has(dependency.to)) throw new RangeError("Dependency references a missing scene entity.");
    if (dependency.from === dependency.to) throw new RangeError("An entity cannot depend on itself.");
    if (typeof dependency.kind !== "string" || !dependency.kind.trim()) throw new TypeError("Dependency kind is required.");
    graph.get(dependency.from).push(dependency.to);
  }
  const visiting = new Set(), visited = new Set();
  const visit = id => {
    if (visiting.has(id)) throw new RangeError("Scene dependency graph contains a cycle at " + id + ".");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const next of graph.get(id) || []) visit(next);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of entityIds) visit(id);
  return document;
}

export function createWorldForgeSceneDocument({ modelId, revision = 1, objects = [], components = [], dependencies = [] } = {}) {
  const document = {
    schema: WORLDFORGE_SCENE_SCHEMA,
    version: WORLDFORGE_SCENE_VERSION,
    modelId: requireId(modelId, "modelId"),
    revision,
    objects: clone(objects),
    components: clone(components),
    dependencies: clone(dependencies)
  };
  return validateWorldForgeSceneDocument(document);
}

function findObject(document, id) {
  const object = document.objects.find(item => item.id === id);
  if (!object) throw new RangeError("Scene object not found: " + id);
  return object;
}
function findComponent(document, id) {
  const component = document.components.find(item => item.id === id);
  if (!component) throw new RangeError("Scene component not found: " + id);
  return component;
}

export function applyWorldForgeSceneCommand(document, command) {
  validateWorldForgeSceneDocument(document);
  if (!plain(command) || typeof command.op !== "string") throw new TypeError("Scene command requires an op.");
  const next = clone(document);
  const op = command.op.toUpperCase();
  if (op === "SCENE.OBJECT.CREATE") {
    const id = requireId(command.objectId, "objectId");
    if (next.objects.some(item => item.id === id)) throw new RangeError("Scene object ID already exists: " + id);
    const parentId = command.parentId ?? null;
    if (parentId !== null) findObject(next, parentId);
    if (typeof command.name !== "string" || !command.name.trim()) throw new TypeError("Object name is required.");
    next.objects.push({ id, name: command.name.trim(), parentId, transform: normalizeTransform(command.transform), componentIds: [] });
  } else if (op === "SCENE.OBJECT.RENAME") {
    const object = findObject(next, requireId(command.objectId, "objectId"));
    if (typeof command.name !== "string" || !command.name.trim()) throw new TypeError("Object name is required.");
    object.name = command.name.trim();
  } else if (op === "SCENE.OBJECT.REPARENT") {
    const object = findObject(next, requireId(command.objectId, "objectId"));
    const parentId = command.parentId ?? null;
    if (parentId !== null) findObject(next, parentId);
    object.parentId = parentId;
  } else if (op === "SCENE.OBJECT.TRANSFORM") {
    const object = findObject(next, requireId(command.objectId, "objectId"));
    object.transform = normalizeTransform(command.transform);
  } else if (op === "SCENE.OBJECT.DELETE") {
    const id = requireId(command.objectId, "objectId");
    const object = findObject(next, id);
    if (next.objects.some(item => item.parentId === id)) throw new Error("Cannot delete an object that still has child objects; reparent or delete children first.");
    if (object.componentIds.length) throw new Error("Cannot delete an object that still owns components; detach them first.");
    if (next.dependencies.some(item => item.from === id || item.to === id)) throw new Error("Cannot delete an object referenced by dependencies; remove those dependencies first.");
    next.objects = next.objects.filter(item => item.id !== id);
  } else if (op === "SCENE.COMPONENT.ATTACH") {
    const id = requireId(command.componentId, "componentId");
    if (next.components.some(item => item.id === id)) throw new RangeError("Scene component ID already exists: " + id);
    const object = findObject(next, requireId(command.objectId, "objectId"));
    if (typeof command.type !== "string" || !command.type.trim()) throw new TypeError("Component type is required.");
    const component = { id, objectId: object.id, type: command.type.trim() };
    if (component.type === "mesh") {
      if (typeof command.meshName !== "string" || !command.meshName.trim()) throw new TypeError("Mesh component requires meshName.");
      if (next.components.some(item => item.type === "mesh" && item.meshName === command.meshName)) throw new RangeError("Mesh is already attached to a scene component: " + command.meshName);
      component.meshName = command.meshName;
    }
    if (command.metadata !== undefined) {
      if (!plain(command.metadata)) throw new TypeError("Component metadata must be a plain object.");
      component.metadata = clone(command.metadata);
    }
    next.components.push(component);
    object.componentIds.push(id);
  } else if (op === "SCENE.COMPONENT.DETACH") {
    const id = requireId(command.componentId, "componentId");
    const component = findComponent(next, id);
    if (next.dependencies.some(item => item.from === id || item.to === id)) throw new Error("Cannot detach a component that is still referenced by dependencies; remove those dependencies first.");
    const object = findObject(next, component.objectId);
    object.componentIds = object.componentIds.filter(value => value !== id);
    next.components = next.components.filter(item => item.id !== id);
  } else if (op === "SCENE.DEPENDENCY.ADD") {
    const id = requireId(command.dependencyId, "dependencyId");
    if (next.dependencies.some(item => item.id === id)) throw new RangeError("Dependency ID already exists: " + id);
    const from = requireId(command.from, "from"), to = requireId(command.to, "to");
    if (typeof command.kind !== "string" || !command.kind.trim()) throw new TypeError("Dependency kind is required.");
    next.dependencies.push({ id, from, to, kind: command.kind.trim() });
  } else if (op === "SCENE.DEPENDENCY.REMOVE") {
    const id = requireId(command.dependencyId, "dependencyId");
    if (!next.dependencies.some(item => item.id === id)) throw new RangeError("Dependency not found: " + id);
    next.dependencies = next.dependencies.filter(item => item.id !== id);
  } else {
    throw new RangeError("Unsupported scene command: " + op);
  }
  return validateWorldForgeSceneDocument(next);
}

export function createWorldForgeSceneHistory(initialDocument, { maxEntries = 50, historyState = null } = {}) {
  validateWorldForgeSceneDocument(initialDocument);
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 10000) throw new RangeError("maxEntries must be 1..10000.");
  let current = clone(initialDocument);
  let transaction = null;
  const undoStack = [], redoStack = [];
  if (historyState && plain(historyState) && historyState.modelId === current.modelId) {
    for (const entry of (Array.isArray(historyState.undo) ? historyState.undo.slice(-maxEntries) : [])) {
      validateWorldForgeSceneDocument(entry.before);
      validateWorldForgeSceneDocument(entry.after);
      if (entry.before.modelId !== current.modelId || entry.after.modelId !== current.modelId) throw new Error("Persisted scene history belongs to another model.");
      undoStack.push({ before: clone(entry.before), after: clone(entry.after), label: String(entry.label || "Scene edit") });
    }
    for (const entry of (Array.isArray(historyState.redo) ? historyState.redo.slice(-maxEntries) : [])) {
      validateWorldForgeSceneDocument(entry.before);
      validateWorldForgeSceneDocument(entry.after);
      if (entry.before.modelId !== current.modelId || entry.after.modelId !== current.modelId) throw new Error("Persisted redo history belongs to another model.");
      redoStack.push({ before: clone(entry.before), after: clone(entry.after), label: String(entry.label || "Scene edit") });
    }
  }
  const snapshot = () => clone(transaction ? transaction.draft : current);
  const pushHistory = (before, after, label) => {
    undoStack.push({ before: clone(before), after: clone(after), label: String(label || "Scene edit") });
    if (undoStack.length > maxEntries) undoStack.shift();
    redoStack.length = 0;
  };
  return {
    get modelId() { return current.modelId; },
    get revision() { return current.revision; },
    get transactionOpen() { return !!transaction; },
    get canUndo() { return !transaction && undoStack.length > 0; },
    get canRedo() { return !transaction && redoStack.length > 0; },
    snapshot,
    begin(transactionId, label = "Scene transaction") {
      if (transaction) throw new Error("A scene transaction is already open.");
      requireId(transactionId, "transactionId");
      transaction = { id: transactionId, label: String(label || "Scene transaction"), baseRevision: current.revision, base: clone(current), draft: clone(current) };
      return { transactionId, baseRevision: current.revision };
    },
    apply(command, label = command?.op || "Scene edit") {
      if (transaction) {
        transaction.draft = applyWorldForgeSceneCommand(transaction.draft, command);
        return snapshot();
      }
      const before = clone(current);
      const after = applyWorldForgeSceneCommand(current, command);
      after.revision = current.revision + 1;
      validateWorldForgeSceneDocument(after);
      current = after;
      pushHistory(before, current, label);
      return snapshot();
    },
    commit(transactionId) {
      if (!transaction || transaction.id !== transactionId) throw new Error("Scene transaction ID does not match the open transaction.");
      const pending = transaction;
      try {
        validateWorldForgeSceneDocument(pending.draft);
        if (pending.baseRevision !== current.revision) throw new Error("Scene changed during transaction; optimistic commit refused.");
        const changed = JSON.stringify(pending.base) !== JSON.stringify(pending.draft);
        if (changed) {
          const after = clone(pending.draft);
          after.revision = current.revision + 1;
          validateWorldForgeSceneDocument(after);
          current = after;
          pushHistory(pending.base, current, pending.label);
        }
        transaction = null;
        return snapshot();
      } catch (error) {
        transaction = null;
        throw error;
      }
    },
    rollback(transactionId) {
      if (!transaction || transaction.id !== transactionId) throw new Error("Scene transaction ID does not match the open transaction.");
      transaction = null;
      return snapshot();
    },
    undo() {
      if (transaction) throw new Error("Cannot undo while a scene transaction is open.");
      const entry = undoStack.pop();
      if (!entry) return { changed: false, document: snapshot() };
      redoStack.push(entry);
      const nextRevision = current.revision + 1;
      current = clone(entry.before);
      current.revision = nextRevision;
      return { changed: true, document: snapshot(), label: entry.label };
    },
    redo() {
      if (transaction) throw new Error("Cannot redo while a scene transaction is open.");
      const entry = redoStack.pop();
      if (!entry) return { changed: false, document: snapshot() };
      undoStack.push(entry);
      const nextRevision = current.revision + 1;
      current = clone(entry.after);
      current.revision = nextRevision;
      return { changed: true, document: snapshot(), label: entry.label };
    },
    exportState() {
      if (transaction) throw new Error("Cannot persist an uncommitted scene transaction.");
      return { modelId: current.modelId, undo: clone(undoStack), redo: clone(redoStack) };
    },
    history() {
      return { undo: undoStack.map(item => item.label), redo: redoStack.map(item => item.label), transactionId: transaction?.id || null, revision: current.revision };
    }
  };
}
