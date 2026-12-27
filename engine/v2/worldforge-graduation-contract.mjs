// Operational graduation contract for WorldForge Modeler.
// This is a fail-closed work-order/evidence layer, not a geometry generator.
import { WORLDFORGE_LANGUAGE_SCHEMA } from "./worldforge-gamer-language.mjs";

export const WORLD_FORGE_GRADUATION_SCHEMA = "solo.worldforge.graduation/v1";
export const WORLD_FORGE_GRADUATION_VERSION = "1.0.0";

const freezeDeep = value => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) freezeDeep(child);
  return value;
};

export const WORLD_FORGE_GRADUATION_TASK = freezeDeep({
  schema: WORLD_FORGE_GRADUATION_SCHEMA,
  version: WORLD_FORGE_GRADUATION_VERSION,
  title: "WorldForge Modeler — graduation capstone",
  completionMeaning: "operational capability proven by real authoring and evidence; not model-weight fine-tuning",
  competencyGates: [
    "language-intake", "intent-and-constraints", "scene-understanding", "decomposition",
    "spatial-reasoning", "method-and-skill-selection", "typed-authoring", "scene-assembly",
    "self-critique-and-repair", "persistence-and-delivery", "visual-acceptance", "feedback-learning"
  ],
  capstones: [
    { id: "C1", domain: "gamer-hard-surface", required: ["slang", "polysemy", "references", "typed-authoring", "non-functional-game-prop"] },
    { id: "C2", domain: "library-interior", required: ["interior-classification", "explicit-components", "room-volume", "circulation", "scene-graph", "lighting"] },
    { id: "C3", domain: "residential-courtyard", required: ["outdoor-classification", "single-storey-constraint", "pedestrian-circulation", "landscape", "street-furniture"] },
    { id: "C4", domain: "rpg-village", required: ["world-layout", "distinct-architecture", "bound-spatial-relations", "terrain", "navigation"] },
    { id: "C5", domain: "held-out-mixed-domain", required: ["compositional-generalization", "ambiguity-handling", "no-scene-template"] },
    { id: "C6", domain: "non-destructive-edit-repair", required: ["target-identity", "checkpoint", "typed-mutation", "preservation-audit", "round-trip"] }
  ],
  releaseCriteria: {
    heldOutExplicitRequirementRecall: 0.95,
    criticalViolationsAllowed: 0,
    minimumVisualViews: 14,
    sameHeadRequired: true,
    humanVisualApprovalRequired: true,
    browserFixtureRequired: true,
    regressionRequired: true,
    pagesDeployRequired: true,
    androidSmokeRequired: true
  }
});

const SCENE_SKILLS = Object.freeze({
  "scene.library": ["architecture.shell", "interior.layout", "furniture.authoring", "lighting.authoring"],
  "scene.residential-courtyard": ["low-rise.architecture", "environment.layout", "landscape.authoring", "street-furniture.authoring"],
  "scene.rpg-village": ["medieval.architecture", "environment.layout", "landscape.authoring", "worldbuilding.layout"],
  "scene.interior": ["architecture.shell", "interior.layout", "furniture.authoring", "lighting.authoring"]
});

const conceptSkill = id => {
  if (id.startsWith("constraint.")) return null;
  if (id.startsWith("architecture.")) return "architecture.authoring";
  if (id.startsWith("environment.")) return "environment.authoring";
  if (id.startsWith("weapon.")) return "hard-surface.authoring";
  if (id.startsWith("gear.") || id.startsWith("item.") || id.startsWith("prop.")) return "prop.authoring";
  return "general.authoring";
};

const unique = values => [...new Set(values)];

export function buildWorldForgeGraduationWorkOrder(semanticInterpretation, { availableSkills = [], entityBindings = [] } = {}) {
  if (!semanticInterpretation || semanticInterpretation.schema !== WORLDFORGE_LANGUAGE_SCHEMA) {
    throw new TypeError("A WorldForge language interpretation with the current schema is required.");
  }
  if (!Array.isArray(availableSkills) || availableSkills.some(id => typeof id !== "string" || !id.trim())) {
    throw new TypeError("availableSkills must be an array of non-empty skill IDs.");
  }
  if (!Array.isArray(entityBindings) || entityBindings.some(item =>
    !item || typeof item !== "object" || typeof item.type !== "string" ||
    typeof item.sourceConceptId !== "string" || typeof item.targetConceptId !== "string"
  )) {
    throw new TypeError("entityBindings must contain typed source/target concept bindings.");
  }

  if (semanticInterpretation.requiresClarification || semanticInterpretation.status === "ambiguous") {
    return {
      schema: WORLD_FORGE_GRADUATION_SCHEMA,
      status: "needs_input",
      geometryGenerated: false,
      blockers: ["A critical semantic ambiguity must be resolved before authoring."],
      tasks: [],
      requiredSkills: [],
      missingSkills: []
    };
  }
  const scene = semanticInterpretation.scene;
  if (!scene || !Array.isArray(scene.components) || !scene.components.length) {
    return {
      schema: WORLD_FORGE_GRADUATION_SCHEMA,
      status: "needs_scene_understanding",
      geometryGenerated: false,
      blockers: ["The description has no recognized scene composition."],
      tasks: [],
      requiredSkills: [],
      missingSkills: []
    };
  }

  const rootConceptId = scene.id === "scene.library" ? "architecture.library"
    : scene.id === "scene.residential-courtyard" ? "environment.residential-courtyard"
    : scene.id === "scene.rpg-village" ? "environment.village"
    : "architecture.room";
  const components = scene.components.map((item, index) => ({
    taskId: "component-" + String(index + 1).padStart(3, "0"),
    conceptId: item.conceptId,
    role: item.role,
    inferred: item.inferred === true,
    ...(item.value !== undefined ? { value: item.value } : {}),
    skillId: conceptSkill(item.conceptId),
    authoringRequired: !item.conceptId.startsWith("constraint."),
    geometryGenerated: false
  }));
  const requiredSkills = unique([
    ...(SCENE_SKILLS[scene.id] || ["general.authoring"]),
    ...components.map(item => item.skillId).filter(Boolean)
  ]);
  const available = new Set(availableSkills);
  const missingSkills = requiredSkills.filter(id => !available.has(id));
  const bindableConcepts = new Set([
    ...(semanticInterpretation.objects || []).map(item => item.id),
    ...components.map(item => item.conceptId),
    rootConceptId
  ]);
  const relations = (semanticInterpretation.relations || []).map((item, index) => {
    const binding = entityBindings.find(candidate =>
      candidate.type === item.type && (!candidate.evidence || candidate.evidence === item.evidence)
    );
    const sourceConceptId = item.sourceConceptId || binding?.sourceConceptId;
    const targetConceptId = item.targetConceptId || binding?.targetConceptId;
    const hasExplicitEndpoints = !item.needsEntityBinding && item.sourceConceptId && item.targetConceptId;
    const hasSuppliedBinding = !!binding;
    const validBinding = (hasExplicitEndpoints || hasSuppliedBinding) &&
      sourceConceptId && targetConceptId && sourceConceptId !== targetConceptId &&
      bindableConcepts.has(sourceConceptId) && bindableConcepts.has(targetConceptId);
    return {
      relationId: "relation-" + String(index + 1).padStart(3, "0"),
      type: item.type,
      evidence: item.evidence,
      sourceConceptId: validBinding ? sourceConceptId : null,
      targetConceptId: validBinding ? targetConceptId : null,
      needsEntityBinding: !validBinding,
      reason: validBinding
        ? "Endpoints were supplied explicitly and validated against scene entities."
        : "The language parser has not supplied ordered entity endpoints; do not infer them from catalog order."
    };
  });
  const blockers = [
    ...missingSkills.map(id => "Missing registered authoring skill: " + id),
    ...relations.filter(item => item.needsEntityBinding).map(item => "Spatial relation requires explicit entity binding: " + item.type)
  ];
  const status = missingSkills.length ? "blocked_missing_skills"
    : relations.some(item => item.needsEntityBinding) ? "needs_relation_binding"
    : "ready_for_authoring";
  return {
    schema: WORLD_FORGE_GRADUATION_SCHEMA,
    version: WORLD_FORGE_GRADUATION_VERSION,
    status,
    scene: { id: scene.id, label: scene.label, scope: scene.scope, rootConceptId },
    source: semanticInterpretation.source,
    explicitRequirements: components.filter(item => !item.inferred),
    inferredDefaults: components.filter(item => item.inferred),
    constraints: components.filter(item => item.conceptId.startsWith("constraint.")),
    tasks: components,
    relations,
    requiredSkills,
    missingSkills,
    unknownTerms: [...(semanticInterpretation.unknownTerms || [])],
    blockers,
    executionPlan: [],
    geometryGenerated: false,
    executionStarted: false,
    completionClaimAllowed: false,
    requiredEvidence: [
      "typed-command-results", "scene-graph-audit", "geometry-topology-audit",
      "scale-and-material-audit", "14-view-visual-report", "save-reopen-round-trip",
      "human-visual-approval"
    ]
  };
}

export function evaluateWorldForgeGraduationEvidence({
  workOrder,
  executionReport = null,
  sceneReport = null,
  geometryReport = null,
  persistenceReport = null,
  visualReport = null,
  humanReview = null
} = {}) {
  const blockers = [];
  if (!workOrder || workOrder.schema !== WORLD_FORGE_GRADUATION_SCHEMA) blockers.push("Missing or invalid graduation work order.");
  if (workOrder?.status !== "ready_for_authoring") blockers.push("Work order is not ready for authoring.");
  if (executionReport?.completed !== true || executionReport?.typedCommandsOnly !== true) blockers.push("Typed command execution is incomplete or unverified.");
  if (sceneReport?.passed !== true) blockers.push("Scene graph validation did not pass.");
  if (geometryReport?.passed !== true) blockers.push("Geometry validation did not pass.");
  if (persistenceReport?.roundTripPassed !== true) blockers.push("Save/reopen round-trip was not verified.");
  if (!Number.isInteger(visualReport?.viewCount) || visualReport.viewCount < 14 || visualReport?.passed !== true) blockers.push("Fourteen-view visual validation did not pass.");
  if (humanReview?.approved !== true) blockers.push("Human visual approval is missing.");
  const passed = blockers.length === 0;
  return {
    schema: WORLD_FORGE_GRADUATION_SCHEMA,
    passed,
    graduated: passed,
    score: passed ? 100 : 0,
    scoreMeaning: "binary evidence gate; not an artistic-quality score",
    blockers,
    geometryGenerated: executionReport?.geometryGenerated === true,
    humanReviewRecorded: humanReview?.approved === true
  };
}
