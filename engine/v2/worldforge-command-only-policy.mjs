// Runtime guard for every external WorldForge workspace/agent integration.
// Model mutations must enter through the typed command center; missing commands fail closed.
export const WORLD_FORGE_COMMAND_ONLY_POLICY = Object.freeze({
  id: "worldforge-command-only/v1",
  scope: "all-projects-all-modeling-methods",
  mutationEntryPoint: "window.worldForgeCommandCenter.execute",
  workspaceEnvelope: "run_modeler_command",
  rejectDirectSceneAccess: true,
  qaFixtureException: "trusted-playwright-init-flag-only",
  failClosed: true
});

const READ_ONLY_ACTIONS = new Set([
  "inspect", "describe_model", "evaluate_spatial", "mfg_preflight",
  "open_model", "open_shared_project", "set_camera",
  "export_glb"
]);

const DIRECT_MUTATORS = new Set([
  "normalizeTec9OpaqueMaterials", "ensureRoot", "createBlockoutPrimitive", "importGLBBase64",
  "createMeshFromGeometry", "setTransform", "removeMesh", "addModifier",
  "updateModifier", "applyModifierStack", "discardModifierStack",
  "restoreMfgCheckpoint", "save_project", "saveProject", "openProject", "deleteProject"
]);

export function worldForgeCommandOnlyError(operation = "direct model mutation") {
  const error = new Error(
    "WORLD_FORGE_COMMAND_ONLY: " + operation +
    " заблокирована. Изменения модели разрешены только через run_modeler_command с валидной типизированной командой WorldForge. " +
    "Если подходящей команды нет, остановись и сообщи, что операция пока не поддерживается; не обходи запрет генератором, Babylon.js или ручной геометрией."
  );
  error.code = "WORLD_FORGE_COMMAND_ONLY";
  return error;
}

export function createCommandOnlyWorkspaceFacade(workspace, { allowTestFixtureAccess = false } = {}) {
  if (!workspace || typeof workspace !== "object" || typeof workspace.execute !== "function") {
    throw new TypeError("A WorldForge workspace with execute(command) is required.");
  }
  return new Proxy(workspace, {
    get(target, property) {
      if (property === "scene") {
        if (allowTestFixtureAccess === true) return Reflect.get(target, property, target);
        throw worldForgeCommandOnlyError("Прямой доступ к Babylon.js scene");
      }
      if (DIRECT_MUTATORS.has(property)) {
        if (property === "restoreMfgCheckpoint" && allowTestFixtureAccess === true) {
          const recovery = Reflect.get(target, property, target);
          return typeof recovery === "function" ? recovery.bind(target) : recovery;
        }
        return () => { throw worldForgeCommandOnlyError(String(property)); };
      }
      if (property === "execute") {
        return async request => {
          const op = request?.op;
          if (op === "run_modeler_command") {
            if (!request.command || typeof request.command !== "object" || Array.isArray(request.command)) {
              throw new TypeError("run_modeler_command requires a typed command object.");
            }
            return Reflect.apply(target.execute, target, [request]);
          }
          if (!READ_ONLY_ACTIONS.has(op)) throw worldForgeCommandOnlyError(String(op || "unknown workspace action"));
          return Reflect.apply(target.execute, target, [request]);
        };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
    set() {
      throw worldForgeCommandOnlyError("Изменение свойств workspace напрямую");
    },
    defineProperty() {
      throw worldForgeCommandOnlyError("Изменение структуры workspace напрямую");
    },
    deleteProperty() {
      throw worldForgeCommandOnlyError("Удаление свойств workspace напрямую");
    }
  });
}
