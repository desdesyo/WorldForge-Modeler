// SOLO WorldForge Production Agent.
// Routes requests only to real, explicitly supported authoring specialists.
import { getMandatoryMfgExecutionSteps } from "./worldforge-modeling-pipeline.mjs?v=20261207-pipeline-v3";
import { interpretWorldForgeDescription } from "./worldforge-gamer-language.mjs";
import { buildWorldForgeGraduationWorkOrder } from "./worldforge-graduation-contract.mjs";
import { WORLD_FORGE_SCENE_SKILL_IDS, compileWorldForgeSceneAuthoringPlan } from "./worldforge-scene-authoring-skills.mjs";
import { compileWorldForgeObjectAuthoringPlan } from "./worldforge-object-authoring.mjs";
// Unknown tasks are blocked instead of being silently replaced with procedural primitives.
export const WORLDFORGE_PRODUCTION_AGENT_VERSION = "3.0.0";

const SPECIALISTS = Object.freeze([
  { id: "p90", label: "P90", patterns: [/\bp[ -]?90\b/i, /пи[ -]?90/i] },
  { id: "tec9", label: "TEC-9", patterns: [/\btec[ -]?9\b/i, /тек[ -]?9/i] },
  { id: "ak74", label: "АК-74", patterns: [/\bak[ -]?74\b/i, /ак[ -]?74/i] },
  { id: "mp5a3-r4", label: "MP5A3", patterns: [/\bmp5(?:a3)?\b/i, /мп5/i] },
  { id: "cat-figurine", label: "Статуэтка кошки", patterns: [/кошк|кот[а-яё]* фигур|cat figurine/i] },
  { id: "cottage", label: "Коттедж", patterns: [/коттедж|(?:^|[^а-яё])дом(?:а)?(?:$|[^а-яё])|cottage|house/i] },
  { id: "tarrhun-bottle", label: "Бутылка тархуна", patterns: [/тархун|бутылк[а-яё]*|bottle/i] },
  { id: "gaming-monitor", label: "Игровой монитор", patterns: [/монитор|monitor|display/i] },
  { id: "car-wheel", label: "Автомобильное колесо", patterns: [/колес[оа]|wheel|шина|tire/i] },
  { id: "diamond-fork", label: "Алмазная вилка", patterns: [/вилк[а-яё]*|fork/i] },
  { id: "ballpoint-pen", label: "Шариковая ручка", patterns: [/ручк[а-яё]*|pen/i] },
  { id: "hunting-knife", label: "Охотничий нож", patterns: [/охотнич[а-яё]*\s+нож|hunting\s+knife/i] }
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

export function planWorldForgeProduction({ prompt, referenceCount = 0, referenceIds = null, activeModelId = null, planId = null, availableAuthoringSkills = WORLD_FORGE_SCENE_SKILL_IDS, entityBindings = [] } = {}) {
  const request = String(prompt || "").trim();
  const semanticInterpretation = interpretWorldForgeDescription(request);

  // General object authoring is separate from the three whole-scene compilers.
  // The furniture skill decomposes the object into semantic parts and creates editable meshes.
  if (CREATE_INTENT.test(request) && semanticInterpretation.objects?.some(item => item.id === "furniture.stool")) {
    const objectAuthoringPlan = compileWorldForgeObjectAuthoringPlan({
      semanticInterpretation,
      planId: planId || "worldforge-stool"
    });
    if (objectAuthoringPlan.status !== "ready") {
      return { status: objectAuthoringPlan.status, route: "object-authoring-capabilities-missing",
        method: "component-based-typed-authoring", reason: (objectAuthoringPlan.blockers || []).join(" "),
        semanticInterpretation, objectAuthoringPlan, plan: [], geometryGenerated: false };
    }
    semanticInterpretation.scene = objectAuthoringPlan.scene;
    semanticInterpretation.scene.components = objectAuthoringPlan.expected.requiredRoles
      ? Object.entries(objectAuthoringPlan.expected.requiredRoles).map(([role, count]) => ({ conceptId: "furniture.stool", role, count, inferred: false }))
      : [];
    return { status: "ready", route: "scene-authoring", method: "component-based-typed-object-authoring",
      specialist: { id: "furniture.stool", label: "Деревянный мастерской табурет" },
      semanticInterpretation, objectAuthoringPlan, sceneAuthoringPlan: objectAuthoringPlan,
      sceneAuthoringWorkOrder: { status: "ready_for_authoring", tasks: semanticInterpretation.scene.components,
        blockers: [], geometryGenerated: false, completionClaimAllowed: false },
      plan: objectAuthoringPlan.commands, commands: objectAuthoringPlan.commands,
      executionRequired: true, geometryGenerated: false, completionClaimAllowed: false };
  }
  if (!request) return { status: "blocked", reason: "Опиши объект или операцию.", route: "none", plan: [] };
  if (!Number.isInteger(referenceCount) || referenceCount < 0 || referenceCount > 20) {
    throw new RangeError("Количество референсов должно быть целым числом от 0 до 20.");
  }

  if (semanticInterpretation.scene) {
    const sceneWorkOrder = buildWorldForgeGraduationWorkOrder(semanticInterpretation, { availableSkills: availableAuthoringSkills, entityBindings });
    if (sceneWorkOrder.status !== "ready_for_authoring") {
      return { status: sceneWorkOrder.status === "needs_input" ? "needs_input" : "blocked", route: "scene-authoring-capabilities-missing",
        method: "typed-scene-authoring", reason: sceneWorkOrder.blockers.join(" "), semanticInterpretation,
        sceneAuthoringWorkOrder: sceneWorkOrder, plan: [], geometryGenerated: false };
    }
    const sceneAuthoringPlan = compileWorldForgeSceneAuthoringPlan({ semanticInterpretation, workOrder: sceneWorkOrder,
      planId: planId || ("worldforge-" + sceneWorkOrder.scene.id) });
    if (sceneAuthoringPlan.status !== "ready") {
      return { status: "blocked", route: "scene-authoring-skill-unavailable", method: "typed-scene-authoring",
        reason: (sceneAuthoringPlan.blockers || ["Scene compiler did not produce an executable plan."]).join(" "),
        semanticInterpretation, sceneAuthoringWorkOrder: sceneWorkOrder, sceneAuthoringPlan, plan: [], geometryGenerated: false };
    }
    return { status: "ready", route: "scene-authoring", method: "registered-domain-skills+typed-command-bridge",
      specialist: { id: sceneWorkOrder.scene.id, label: sceneWorkOrder.scene.label }, semanticInterpretation,
      sceneAuthoringWorkOrder: sceneWorkOrder, sceneAuthoringPlan, plan: sceneAuthoringPlan.commands,
      commands: sceneAuthoringPlan.commands, executionRequired: true, geometryGenerated: false, completionClaimAllowed: false };
  }

  const huntingKnifeRequest = /охотнич[а-яё]*\s+нож|hunting\s+knife/i.test(request);
  if (huntingKnifeRequest && CREATE_INTENT.test(request)) {
    const specialist = { id: "hunting-knife", label: "Охотничий нож" };
    if (referenceCount < 2) {
      return {
        status: "needs_input",
        route: "reference-driven-command-reconstruction",
        method: "typed-authoring-plan",
        specialist,
        question: "Для авторской реконструкции нужны минимум два сохранённых ракурса одного ножа. Сохрани их в библиотеку; в имени файла или назначении укажи «knife» либо «охотничий нож», чтобы не смешать их с фотографиями других объектов.",
        requiredReferenceCount: 2,
        plan: [],
        geometryGenerated: false
      };
    }
    if (!Array.isArray(referenceIds) || referenceIds.length !== referenceCount ||
        referenceIds.some(id => typeof id !== "string" || !id.trim()) ||
        new Set(referenceIds).size !== referenceIds.length) {
      return {
        status: "needs_input",
        route: "reference-driven-command-reconstruction",
        method: "typed-authoring-plan",
        specialist,
        question: "Нужны точные ID сохранённых фотографий. Сначала выполни AUTHORING.REFERENCES.LIST; текстовые описания не заменяют сами изображения.",
        requiredReferenceCount: 2,
        plan: [],
        geometryGenerated: false
      };
    }
    if (typeof activeModelId !== "string" || !/^[a-z0-9][a-z0-9._-]{1,79}$/i.test(activeModelId)) {
      return {
        status: "needs_input",
        route: "reference-driven-command-reconstruction",
        method: "typed-authoring-plan",
        specialist,
        question: "Сначала открой отдельный редактируемый проект для охотничьего ножа. Существующие принятые модели не используются как черновик.",
        requiredReferenceCount: 2,
        plan: [],
        geometryGenerated: false
      };
    }
    const resolvedPlanId = typeof planId === "string" && planId.trim()
      ? planId.trim()
      : "hunting-knife-" + activeModelId;
    if (resolvedPlanId.length > 100) throw new RangeError("planId must be at most 100 characters.");
    const command = {
      op: "AUTHORING.PLAN.CREATE",
      planId: resolvedPlanId,
      objectName: "Охотничий нож",
      objectType: "non-functional-game-prop",
      referenceIds: [...referenceIds],
      units: "millimetres",
      coordinateFrame: { right: "+X", up: "+Y", forward: "+Z" }
    };
    return {
      status: "ready",
      route: "reference-driven-command-reconstruction",
      method: "typed-authoring-plan",
      specialist,
      object: { id: specialist.id, label: specialist.label, type: "non-functional-game-prop" },
      plan: [command],
      commands: [command],
      nextStage: "references",
      humanApprovalRequired: true,
      geometryGenerated: false,
      reason: "Создан будет только provenance-aware план. Геометрия не генерируется автоматически и может изменяться только последующими типизированными командами после проверки референсов."
    };
  }

  const p90Request = /\bp[ -]?90\b/i.test(request) || /пи[ -]?90/i.test(request);
  const geometryOperation = requestedMfgGeometryOperation(request);
  if (geometryOperation) {
    return {
      status: "blocked",
      route: "command-only-required",
      method: "typed-command-required",
      reason: COMMAND_ONLY_BLOCK_REASON,
      specialist: activeModelId ? { id: activeModelId, label: activeModelId } : null,
      plan: []
    };
  }
  if (p90Request) {
    if (CREATE_INTENT.test(request) || REVIEW_INTENT.test(request)) {
      return { status: "blocked", route: "command-only-required", method: "typed-command-required", reason: COMMAND_ONLY_BLOCK_REASON, specialist: { id: "p90", label: "P90" }, plan: [] };
    }
    return {
      status: "needs_input",
      route: "open-existing-project",
      method: "read-only-project-open",
      reason: "Открой уже сохранённый P90 через каталог проектов. Production Agent не запускает генератор специалиста для открытия модели.",
      specialist: { id: "p90", label: "P90" },
      plan: []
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
      status: "blocked",
      route: "command-only-required",
      method: "typed-command-required",
      reason: COMMAND_ONLY_BLOCK_REASON,
      specialist: { id: activeModelId, label: activeModelId },
      plan: []
    };
  }

  const matches = SPECIALISTS.filter(item => item.patterns.some(pattern => pattern.test(request)));
  if (matches.length !== 1) {
    const sceneAuthoringWorkOrder = semanticInterpretation.scene
      ? buildWorldForgeGraduationWorkOrder(semanticInterpretation, { availableSkills: availableAuthoringSkills, entityBindings })
      : null;
    return {
      status: "blocked",
      route: semanticInterpretation.scene ? "scene-authoring-capabilities-missing" : "unsupported",
      method: "none",
      reason: matches.length > 1
        ? "Запрос подходит сразу нескольким готовым специалистам. Уточни один объект."
        : sceneAuthoringWorkOrder
          ? "Сцена понята и разложена на авторские задачи, но создание заблокировано до регистрации всех требуемых специализированных навыков и разрешения пространственных связей."
          : "Для этого объекта пока нет универсального генератора геометрии с нуля. Агент не будет подменять его примитивами или случайной процедурной геометрией.",
      specialist: null,
      semanticInterpretation,
      ...(sceneAuthoringWorkOrder ? { sceneAuthoringWorkOrder } : {}),
      plan: [],
      geometryGenerated: false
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
    status: "needs_input",
    route: "open-existing-project",
    method: "read-only-project-open",
    reason: "Открой сохранённую модель через каталог проектов. Production Agent не вызывает authored generator для создания или открытия модели.",
    specialist: { id: specialist.id, label: specialist.label },
    plan: []
  };
}

export function getWorldForgeSpecialists() {
  return SPECIALISTS.map(({ id, label }) => ({ id, label }));
}
