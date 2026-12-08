// Trusted, bounded in-browser orchestration for WorldForge production tools.
// Tool handlers are registered by the modeler page; no eval, shell, or arbitrary code.
const plainObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const WORLD_FORGE_EMPTY_ARGS = Object.freeze({
  type: "object",
  properties: {},
  required: [],
  additionalProperties: false
});

export const CAT_FIGURINE_AUTONOMOUS_PLAN = Object.freeze([
  Object.freeze({ tool: "inspect_workspace", arguments: {} }),
  Object.freeze({ tool: "build_cat_geometry", arguments: {} }),
  Object.freeze({ tool: "instantiate_cat", arguments: {} }),
  Object.freeze({ tool: "audit_cat", arguments: {} }),
  Object.freeze({ tool: "export_publish_cat", arguments: {} }),
  Object.freeze({ tool: "accept_artifact", arguments: {} })
]);

export function createWorldForgeToolRegistry() {
  const tools = new Map();

  return {
    register(name, schema, handler) {
      if (typeof name !== "string" || !/^[a-z][a-z0-9_]{1,63}$/.test(name)) {
        throw new TypeError("Invalid WorldForge tool name.");
      }
      if (!plainObject(schema) || schema.type !== "object" || typeof handler !== "function") {
        throw new TypeError("A JSON object schema and trusted handler are required.");
      }
      if (tools.has(name)) throw new Error("WorldForge tool already registered: " + name);
      tools.set(name, { schema: structuredClone(schema), handler });
    },

    list() {
      return [...tools.entries()].map(([name, value]) => ({
        type: "function",
        function: { name, parameters: structuredClone(value.schema) }
      }));
    },

    async execute(name, argumentsValue = {}) {
      const tool = tools.get(name);
      if (!tool) throw new Error("WorldForge tool is not registered: " + name);
      if (!plainObject(argumentsValue)) throw new TypeError(name + ": arguments must be an object.");
      const properties = tool.schema.properties || {};
      const required = tool.schema.required || [];
      if (tool.schema.additionalProperties === false) {
        const extra = Object.keys(argumentsValue).filter(key => !(key in properties));
        if (extra.length) throw new TypeError(name + ": unexpected arguments: " + extra.join(", "));
      }
      const missing = required.filter(key => !(key in argumentsValue));
      if (missing.length) throw new TypeError(name + ": missing arguments: " + missing.join(", "));
      for (const [key, value] of Object.entries(argumentsValue)) {
        const expected = properties[key]?.type;
        if (expected === "string" && typeof value !== "string") throw new TypeError(name + ": " + key + " must be a string.");
        if (expected === "number" && (typeof value !== "number" || !Number.isFinite(value))) throw new TypeError(name + ": " + key + " must be finite.");
        if (expected === "boolean" && typeof value !== "boolean") throw new TypeError(name + ": " + key + " must be boolean.");
        if (expected === "object" && !plainObject(value)) throw new TypeError(name + ": " + key + " must be an object.");
        if (expected === "array" && !Array.isArray(value)) throw new TypeError(name + ": " + key + " must be an array.");
      }
      return tool.handler(argumentsValue);
    }
  };
}

export async function runWorldForgePlan({ registry, plan, maxSteps = 12, onStep = () => {} }) {
  if (!registry || typeof registry.execute !== "function" || !Array.isArray(plan) || !plan.length) {
    throw new TypeError("A tool registry and non-empty plan are required.");
  }
  const limit = Math.max(1, Math.min(30, Math.floor(maxSteps)));
  const steps = [];
  const toolResults = [];
  const seen = new Set();

  for (let index = 0; index < Math.min(plan.length, limit); index++) {
    const item = plan[index];
    if (!item || typeof item.tool !== "string" || !plainObject(item.arguments || {})) {
      return { status: "failed", message: "Malformed plan step.", steps, tool_results: toolResults };
    }
    const fingerprint = JSON.stringify([item.tool, item.arguments || {}]);
    if (seen.has(fingerprint)) {
      return { status: "blocked", message: "Repeated tool call blocked: " + item.tool, steps, tool_results: toolResults };
    }
    seen.add(fingerprint);
    const entry = { step: index + 1, tool: item.tool, status: "running" };
    steps.push(entry);
    onStep({ ...entry, total: Math.min(plan.length, limit) });
    try {
      const result = await registry.execute(item.tool, item.arguments || {});
      if (result?.ok === false) throw new Error(result.message || "Tool reported failure.");
      entry.status = "ok";
      toolResults.push({ tool: item.tool, status: "ok", result });
      onStep({ ...entry, total: Math.min(plan.length, limit), result });
      if (item.tool === "accept_artifact" && result?.accepted !== true) {
        return { status: "needs_review", message: "Technical acceptance gate did not return accepted=true.", steps, tool_results: toolResults };
      }
    } catch (error) {
      entry.status = "failed";
      entry.error = String(error?.message || error).slice(0, 1000);
      toolResults.push({ tool: item.tool, status: "failed", error: entry.error });
      onStep({ ...entry, total: Math.min(plan.length, limit) });
      return { status: "failed", message: item.tool + " failed: " + entry.error, steps, tool_results: toolResults };
    }
  }

  if (plan.length > limit) {
    return { status: "step_limit", message: "Stopped at the configured step limit.", steps, tool_results: toolResults };
  }
  const accepted = toolResults.some(item => item.tool === "accept_artifact" && item.status === "ok" && item.result?.accepted === true);
  return {
    status: accepted ? "completed" : "needs_review",
    message: accepted ? "Cat figurine passed the technical production and GLB handoff gates. Artistic similarity remains a separate human review." : "Technical acceptance was not established.",
    steps,
    tool_results: toolResults
  };
}
