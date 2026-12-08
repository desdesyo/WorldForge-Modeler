// Versioned, reusable modeling workflow for the SOLO WorldForge authoring agent.
// Derived from the supplied Blender fundamentals, modeling-methods overview,
// and MFG game-weapon hard-surface pipeline. This is an executable gate template,
// not a claim that a stage has passed.
export const WORLD_FORGE_MODELING_PIPELINE_VERSION = "2.0.0";

const HARD_SURFACE_STAGES = Object.freeze([
  { id: "method", label: "Выбор метода", tool: "select_mfg_method", evidence: "Класс объекта, метод, доступные операции и ограничения зафиксированы." },
  { id: "references", label: "Референсы и масштаб", tool: "verify_mfg_references", evidence: "Не менее двух сохранённых ракурсов и явное подтверждение набора пользователем." },
  { id: "blockout", label: "Blockout и пропорции", tool: "verify_mfg_blockout", evidence: "Сохранённая исходная версия с полным набором крупных форм." },
  { id: "high-poly", label: "High Poly Master", tool: "verify_mfg_high_poly", evidence: "Отдельная сохранённая версия с реальным изменением геометрии относительно Blockout." },
  { id: "low-poly", label: "Отдельный игровой Low Poly", tool: "create_mfg_low_poly", evidence: "Отдельный меш создан из High Poly; силуэт и формы сохранены." },
  { id: "topology", label: "Топология и нормали", tool: "inspect_mfg_topology", evidence: "Фактическая проверка индексов, вырожденных треугольников и рёбер." },
  { id: "uv", label: "UV-развёртка", tool: "validate_mfg_uv", evidence: "UV0 существует, конечен и находится в диапазоне 0..1; дополнительные проверки отмечаются отдельно." },
  { id: "bake", label: "Запекание карт", tool: "bake_mfg_textures", evidence: "Фактически созданы и проверены Base Color, tangent-space Normal, ray-cast AO и ORM; пропущенных мешей нет." },
  { id: "pbr", label: "PBR-материалы", tool: "inspect_mfg_pbr", evidence: "Материалы Low Poly проверены по типу, параметрам и назначенным текстурам." },
  { id: "pipeline-audit", label: "Сводный аудит этапов", tool: "audit_mfg_pipeline", evidence: "Каждый обязательный этап имеет проверяемое свидетельство; неподдерживаемые операции остаются блокерами." },
  { id: "export-roundtrip", label: "Экспорт и повторный импорт", tool: "publish_current_model", evidence: "GLB экспортирован, повторно импортирован и передан в библиотеку без потери геометрии." },
  { id: "final-audit", label: "Финальный технический аудит", tool: "audit_mfg_final", evidence: "Экспортированный GLB повторно импортирован; геометрия, материалы и ракурсы повторно проверены." },
  { id: "visual-review", label: "Ручная сверка с референсами", tool: "confirm_visual_similarity", evidence: "Пользователь осмотрел итоговую модель в шести ракурсах и подтвердил пропорции, силуэт, детали и негативные пространства." },
  { id: "acceptance", label: "Приёмка ассета", tool: "accept_artifact", evidence: "Все технические gates пройдены, а художественное сходство отдельно подтверждено пользователем." }
]);

const HARD_SURFACE_MODEL_IDS = new Set(["p90", "tec9", "ak74", "mp5a3-r4"]);
export function isMandatoryHardSurfaceModel(modelId) {
  const id = String(modelId || "").toLowerCase();
  return HARD_SURFACE_MODEL_IDS.has(id) || /(^|[-_])tec[-_]?9($|[-_])/.test(id);
}

export function getMandatoryModelingPipeline(modelId) {
  const required = isMandatoryHardSurfaceModel(modelId);
  return {
    version: WORLD_FORGE_MODELING_PIPELINE_VERSION,
    modelId: modelId || null,
    profile: required ? "hard-surface-game-asset" : "general-authored-asset",
    enforcement: required ? "blocking" : "guided",
    stages: HARD_SURFACE_STAGES.map((stage, index) => ({
      ...stage,
      order: index + 1,
      required,
      gate: required ? "must-pass-before-acceptance" : "must-be-reviewed-and-recorded"
    }))
  };
}

export function getMandatoryMfgExecutionSteps(modelId) {
  if (!isMandatoryHardSurfaceModel(modelId)) return [];
  return HARD_SURFACE_STAGES.slice(0, 9).map(({ tool }) => ({ tool, arguments: {} }));
}
