// Provider-neutral execution contract for the WorldForge modeler.
// Backends are optional adapters. The Babylon editor remains usable without any provider.
export const WORLDFORGE_EXECUTION_SCHEMA = "solo.worldforge.execution/v1";

const plain = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const validId = value => typeof value === "string" && /^[a-z0-9][a-z0-9._-]{1,63}$/i.test(value);
const validCapability = value => typeof value === "string" && /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/i.test(value);

export function createWorldForgeExecutionTask({ id, intent, payload, requiredCapabilities = [], preferredBackend = "auto", metadata = {} } = {}) {
  if (!validId(id)) throw new TypeError("Execution task requires a stable id.");
  if (typeof intent !== "string" || !intent.trim() || intent.length > 160) throw new TypeError("Execution task intent is invalid.");
  if (!plain(payload)) throw new TypeError("Execution task payload must be an object.");
  if (!Array.isArray(requiredCapabilities) || requiredCapabilities.some(item => !validCapability(item))) throw new TypeError("Execution capabilities are invalid.");
  if (preferredBackend !== "auto" && !validId(preferredBackend)) throw new TypeError("Preferred backend id is invalid.");
  if (!plain(metadata)) throw new TypeError("Execution metadata must be an object.");
  return Object.freeze({
    schema: WORLDFORGE_EXECUTION_SCHEMA,
    id,
    intent: intent.trim(),
    payload: structuredClone(payload),
    requirements: Object.freeze([...new Set(requiredCapabilities)].sort()),
    preferredBackend,
    metadata: structuredClone(metadata),
    createdAt: Date.now()
  });
}

export function createWorldForgeBackendRegistry() {
  const providers = new Map();
  return Object.freeze({
    register(provider) {
      if (!plain(provider) || !validId(provider.id) || typeof provider.version !== "string" ||
          !Array.isArray(provider.capabilities) || provider.capabilities.some(item => !validCapability(item)) ||
          typeof provider.execute !== "function") {
        throw new TypeError("Backend adapter must provide id, version, capabilities[] and execute(task).");
      }
      if (providers.has(provider.id)) throw new Error("Backend already registered: " + provider.id);
      providers.set(provider.id, Object.freeze({
        id: provider.id,
        version: provider.version,
        label: String(provider.label || provider.id),
        capabilities: Object.freeze([...new Set(provider.capabilities)].sort()),
        execute: provider.execute,
        health: typeof provider.health === "function" ? provider.health : async () => ({ available: true })
      }));
      return () => providers.delete(provider.id);
    },
    list() {
      return [...providers.values()].map(({ id, version, label, capabilities }) => ({ id, version, label, capabilities: [...capabilities] }));
    },
    async resolve(task) {
      if (task?.schema !== WORLDFORGE_EXECUTION_SCHEMA) throw new TypeError("Unsupported WorldForge execution task schema.");
      const candidates = [...providers.values()].filter(provider => task.requirements.every(capability => provider.capabilities.includes(capability)));
      const ordered = task.preferredBackend === "auto"
        ? candidates
        : candidates.filter(provider => provider.id === task.preferredBackend);
      for (const provider of ordered) {
        const health = await provider.health();
        if (health?.available === true) return { provider, health };
      }
      const known = [...providers.values()].map(provider => provider.id);
      throw new Error("No available backend satisfies [" + task.requirements.join(", ") + "]. Registered: " + (known.join(", ") || "none") + ". No silent downgrade or capability substitution was performed.");
    },
    async execute(task) {
      const { provider, health } = await this.resolve(task);
      const result = await provider.execute(task);
      if (!plain(result) || result.ok !== true) throw new Error("Backend " + provider.id + " did not return an explicit successful result.");
      return { ...result, taskId: task.id, backend: { id: provider.id, version: provider.version }, health };
    }
  });
}

// Stable capability vocabulary. Providers may implement subsets; no provider is mandatory.
export const WORLDFORGE_CAPABILITIES = Object.freeze({
  MESH_CREATE: "geometry.mesh.create",
  MESH_EDIT: "geometry.mesh.edit",
  MODIFIER_BOOLEAN: "geometry.modifier.boolean",
  MODIFIER_SUBDIVISION: "geometry.modifier.subdivision",
  SCULPT: "geometry.sculpt",
  RETOPOLOGY: "geometry.retopology",
  TOPOLOGY_AUDIT: "geometry.topology.audit",
  UV_UNWRAP: "texture.uv.unwrap",
  BAKE_BASE_COLOR: "texture.bake.base-color",
  BAKE_NORMAL: "texture.bake.normal",
  BAKE_AO: "texture.bake.ao",
  PBR_MATERIAL: "material.pbr",
  SCENE_RENDER: "scene.render",
  EXPORT_GLB: "export.gltf",
  EXPORT_BLEND: "export.blend"
});
