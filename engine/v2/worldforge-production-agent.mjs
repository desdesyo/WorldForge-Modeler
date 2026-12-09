// SOLO WorldForge Production Agent.
// Routes requests only to real, explicitly supported authoring specialists.
import { getMandatoryMfgExecutionSteps } from "./worldforge-modeling-pipeline.mjs?v=20261207-pipeline-v3";
// Unknown tasks are blocked instead of being silently replaced with procedural primitives.
export const WORLDFORGE_PRODUCTION_AGENT_VERSION = "2.0.0";

const SPECIALISTS = Object.freeze([
  { id: "p90", label: "P90", patterns: [/\bp[ -]?90\b/i, /пи[ -]?90/i] },
  { id: "tec9", label: "TEC-9", patterns: [/\btec[ -]?9\b/i, /тек[ -]?9/i] },
  { id: "ak74", label: "АК-74", patterns: [/\bak[ -]?74\b/i, /ак[ -]?74/i] },
  { id: "mp5a3-r4", label: "MP5A3", patterns: [/\bmp5(?:a3)?\b/i, /мп5/i] },
  { id: "cat-figurine", label: "Статуэтка кошки", patterns: [/кошк|кот[а-яё]* фигур|cat figurine/i] },
  { id: "cottage", label: "Коттедж", patterns: [/коттедж|дом|cottage|house|здани[ея]/i] },
  { id: "tarrhun-bottle", label: "Бутылка тархуна", patterns: [/тархун|бутылк[а-яё]*|bottle/i] },
  { id: "gaming-monitor", label: "Игровой монитор", patterns: [/монитор|monitor|display/i] },
  { id: "car-wheel", label: "Автомобильное колесо", patterns: [/колес[оа]|wheel|шина|tire/i] },
  { id: "diamond-fork", label: "Алмазная вилка", patterns: [/вилк[а-яё]*|fork/i] },
  { id: "ballpoint-pen", label: "Шариковая ручка", patterns: [/ручк[а-яё]*|pen/i] }
]);

const REVIEW_INTENT = /проверь|аудит|qa|качество|передай|экспорт|опубликуй|publish|audit/i;
const IMAGE_INTENT = /фото|фотограф|изображен|референс|картинк|photo|image|reference/i;
const CREATE_INTENT = /создай|сделай|смоделируй|построй|изготовь|моделируй|create|make|model|build/i;
const COMMAND_ONLY_BLOCK_REASON = "WORLD_FORGE_COMMAND_ONLY: создание через авторский генератор заблокировано. Нужен пошаговый план из типизированных команд WorldForge; если нужной команды нет, остановись и сообщи о неподдерживаемой операции. Запрещено подменять командный мост прямым Babylon.js, процедурным генератором или ручной геометрией.";
function requestedMfgGeometryOperation(prompt) {
  const text = String(prompt || "");
  if (/clear.*variant|очисти.*вариант|отмени.*вариант/i.test(text)) return { operation: "clear" };
  const axisMatch = text.match(/(?:ось|axis)\s*([xyz])|\b([xyz])\b/i);
  const axis = (axisMatch?.[1] || axisMatch?.[2] || "x").toLowerCase();
  if (/mirror|зеркал/i.test(text)) return { operation: "mirror", axis, offset: 0 };
  if (/loop\s*subdivision|subdivision|loop\s*subd|субдив|сглад/i.test(text)) return { operation: "subdivision", maxTriangles: 120000 };
  if (/\barray\b|массив|повторить\s+(?:деталь|элемент|mesh)/i.test(text)) {
    const countMatch = text.match(/(?:count|количеств(?:о)?|на)\s*(\d{1,2})|(\d{1,2})\s*(?:copies|экземпляр|раза)/i);
    const spacingMatch = text.match(/(?:spacing|шаг)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
    return { operation: "array", axis, count: Number(countMatch?.[1] || countMatch?.[2] || 3), spacing: Number((spacingMatch?.[1] || "0.12").replace(",", ".")) };
  }
  return null;
}
const MFG_GATED_SPECIALISTS = new Set(["p90", "tec9", "ak74", "mp5a3-r4"]);
function mfgExecutionSteps(modelId) {
  return getMandatoryMfgExecutionSteps(modelId);
}

export function planWorldForgeProduction({ prompt, referenceCount = 0, activeModelId = null } = {}) {
  const request = String(prompt || "").trim();
  if (!request) return { status: "blocked", reason: "Опиши объект или операцию.", route: "none", plan: [] };
  if (!Number.isInteger(referenceCount) || referenceCount < 0 || referenceCount > 12) {
    throw new RangeError("Количество референсов должно быть целым числом от 0 до 12.");
  }

  const p90Request = /\bp[ -]?90\b/i.test(request) || /пи[ -]?90/i.test(request);
  const geometryOperation = requestedMfgGeometryOperation(request);
  if (geometryOperation) {
    const matchesForGeometry = SPECIALISTS.filter(item => item.patterns.some(pattern => pattern.test(request)));
    const targetModelId = activeModelId || (p90Request ? "p90" : matchesForGeometry.length === 1 ? matchesForGeometry[0].id : null);
    if (!targetModelId) return { status: "needs_input", route: "mfg-geometry-target-required", method: geometryOperation.operation, reason: "Открой модель или укажи её название; затем выбери целевой mesh в MFG Workbench.", specialist: null, plan: [] };
    const plan = [{ tool: "inspect_workspace", arguments: {} }];
    if (!activeModelId) plan.push({ tool: "select_authored_specialist", arguments: { modelId: targetModelId } });
    plan.push({ tool: "select_mfg_method", arguments: {} });
    if (geometryOperation.operation === "clear") plan.push({ tool: "clear_mfg_geometry_variants", arguments: {} });
    else plan.push({ tool: "create_mfg_geometry_variant", arguments: geometryOperation });
    plan.push({ tool: "audit_current_model", arguments: {} });
    return { status: "ready", route: "mfg-geometry-operation", method: "reversible-" + geometryOperation.operation, specialist: { id: targetModelId, label: targetModelId }, plan };
  }
  if (p90Request) {
    if (CREATE_INTENT.test(request)) {
      return { status: "blocked", route: "command-only-required", method: "none", reason: COMMAND_ONLY_BLOCK_REASON, specialist: { id: "p90", label: "P90" }, plan: [] };
    }
    return {
      status: "ready",
      route: "create-authored-specialist",
      method: "mfg-hard-surface-game-prop",
      specialist: { id: "p90", label: "P90" },
      plan: [
        { tool: "inspect_workspace", arguments: {} },
        { tool: "select_authored_specialist", arguments: { modelId: "p90" } },
        { tool: "audit_current_model", arguments: {} },
        ...mfgExecutionSteps("p90"),
        { tool: "audit_mfg_pipeline", arguments: {} },
        { tool: "publish_current_model", arguments: {} },
        { tool: "audit_mfg_final", arguments: {} },
        { tool: "accept_artifact", arguments: {} }
      ]
    };
  }

  if (referenceCount >= 2) {
    return {
      status: "needs_input",
      route: "multi-view",
      method: "orthographic-visual-hull",
      reason: "Для нескольких ракурсов нужен Multi-view: минимум два непараллельных силуэта. Это visual hull, не фотограмметрия; скрытые вогнутости и текстуры автоматически не восстанавливаются.",
      specialist: null,
      plan: [{ tool: "open_multiview_workbench", arguments: { referenceCount } }]
    };
  }

  if (referenceCount === 1 || IMAGE_INTENT.test(request)) {
    return {
      status: "needs_input",
      route: "reference-workbench",
      method: "single-view-reference",
      reason: "Один снимок не раскрывает заднюю сторону и внутреннюю конструкцию. Используй референс-мастерскую и вручную проверь недостающие стороны; автоматическая экструзия не считается полноценной 3D-моделью.",
      specialist: null,
      plan: []
    };
  }

  if (REVIEW_INTENT.test(request) && activeModelId) {
    return {
      status: "ready",
      route: "active-model-review",
      method: "existing-authored-model",
      specialist: { id: activeModelId, label: activeModelId },
      plan: [
        { tool: "inspect_workspace", arguments: {} },
        { tool: "audit_current_model", arguments: {} },
        ...mfgExecutionSteps(activeModelId),
        { tool: "audit_mfg_pipeline", arguments: {} },
        { tool: "publish_current_model", arguments: {} },
        { tool: "audit_mfg_final", arguments: {} },
        { tool: "accept_artifact", arguments: {} }
      ]
    };
  }

  const matches = SPECIALISTS.filter(item => item.patterns.some(pattern => pattern.test(request)));
  if (matches.length !== 1) {
    return {
      status: "blocked",
      route: "unsupported",
      method: "none",
      reason: matches.length > 1
        ? "Запрос подходит сразу нескольким готовым специалистам. Уточни один объект."
        : "Для этого объекта пока нет универсального генератора геометрии с нуля. Агент не будет подменять его примитивами или случайной процедурной геометрией.",
      specialist: null,
      plan: []
    };
  }

  const specialist = matches[0];
  if (CREATE_INTENT.test(request)) {
    return {
      status: "blocked",
      route: "command-only-required",
      method: "none",
      reason: COMMAND_ONLY_BLOCK_REASON,
      specialist: { id: specialist.id, label: specialist.label },
      plan: []
    };
  }
  const OPEN_PRESET_INTENT = /открой|покажи|загрузи|выбери|отобрази|open|show|load|preview/i;
  if (!OPEN_PRESET_INTENT.test(request)) {
    return {
      status: "blocked",
      route: "from-scratch-unavailable",
      method: "none",
      reason: "Создание этой модели с нуля не реализовано. В проекте есть только заранее запрограммированный специалист «" + specialist.label + "», который не является универсальным генератором и не должен выдаваться за новую авторскую работу. Запрос остановлен без открытия заготовки.",
      specialist: null,
      plan: []
    };
  }
  return {
    status: "ready",
    route: "open-existing-specialist",
    method: "existing-authored-preset",

    specialist: { id: specialist.id, label: specialist.label },
    plan: [
      { tool: "inspect_workspace", arguments: {} },
      { tool: "select_authored_specialist", arguments: { modelId: specialist.id } },
      { tool: "audit_current_model", arguments: {} },
      ...mfgExecutionSteps(specialist.id),
      { tool: "audit_mfg_pipeline", arguments: {} },
      { tool: "publish_current_model", arguments: {} },
      { tool: "audit_mfg_final", arguments: {} },
      { tool: "accept_artifact", arguments: {} }
    ]
  };
}

export function getWorldForgeSpecialists() {
  return SPECIALISTS.map(({ id, label }) => ({ id, label }));
}
