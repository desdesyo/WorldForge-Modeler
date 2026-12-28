// Mandatory TEC-9 reference-first workflow gates for the WorldForge command engine.
export const TEC9_REFERENCE_POLICY_VERSION = "1.0.0";
export const TEC9_REQUIRED_REFERENCE_VIEWS = Object.freeze(["tec9-original-left","tec9-original-right"]);
export const TEC9_GEOMETRY_MUTATION_OPS = Object.freeze([
  "TRANSFORM.APPLY","GEOMETRY.CREATE_MESH","GEOMETRY.BEVEL","GEOMETRY.SUBDIVIDE","GEOMETRY.MIRROR","GEOMETRY.ARRAY",
  "GEOMETRY.STACK.APPLY","GEOMETRY.STACK.DISCARD","GEOMETRY.STACK.REFRESH","GEOMETRY.DEFORM"
]);
const plain = value => !!value && typeof value === "object" && !Array.isArray(value);
const nonempty = value => typeof value === "string" && value.trim().length >= 12;
const tec9 = modelId => /tec[-_]?9/i.test(String(modelId || ""));
const exactViews = values => Array.isArray(values) &&
  TEC9_REQUIRED_REFERENCE_VIEWS.every(id => values.includes(id)) &&
  new Set(values).size === TEC9_REQUIRED_REFERENCE_VIEWS.length;

export function auditTec9ReferenceInventory(references = []) {
  const found = new Map((Array.isArray(references) ? references : []).map(item => [item?.id, item]));
  const missing = TEC9_REQUIRED_REFERENCE_VIEWS.filter(id => {
    const item = found.get(id);
    return !item || !nonempty(item.url || item.sourceUrl);
  });
  return {
    policyVersion: TEC9_REFERENCE_POLICY_VERSION,
    requiredViews: [...TEC9_REQUIRED_REFERENCE_VIEWS],
    availableViews: TEC9_REQUIRED_REFERENCE_VIEWS.filter(id => !missing.includes(id)),
    missingViews: missing,
    passed: missing.length === 0
  };
}

export function createTec9ReferenceAnalysis({ modelId, references, observations } = {}) {
  if (!tec9(modelId)) throw new TypeError("Reference-first analysis is reserved for a TEC-9 project.");
  const inventory = auditTec9ReferenceInventory(references);
  if (!inventory.passed) throw new Error("Для анализа нужны оба проверенных ракурса TEC-9: слева и справа.");
  if (!plain(observations)) throw new TypeError("REFERENCE.ANALYZE requires observations keyed by reference view ID.");
  const normalized = {};
  for (const id of TEC9_REQUIRED_REFERENCE_VIEWS) {
    const items = observations[id];
    if (!Array.isArray(items) || items.length < 3 || !items.every(nonempty)) {
      throw new Error("Для ракурса " + id + " укажи минимум три конкретных визуальных ориентира.");
    }
    normalized[id] = items.map(value => value.trim());
  }
  return {
    policyVersion: TEC9_REFERENCE_POLICY_VERSION,
    modelId,
    referenceIds: [...TEC9_REQUIRED_REFERENCE_VIEWS],
    observations: normalized,
    analyzedAt: new Date().toISOString(),
    status: "reference-observations-recorded"
  };
}

export function createTec9ReferenceAlignment({ modelId, analysis, lengthMm, axisMap } = {}) {
  if (!tec9(modelId) || analysis?.modelId !== modelId || analysis?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION) {
    throw new Error("Сначала выполни REFERENCE.ANALYZE для этого проекта TEC-9.");
  }
  if (!Number.isFinite(lengthMm) || lengthMm <= 0) throw new RangeError("REFERENCE.ALIGN requires a measured positive reference lengthMm.");
  if (!plain(axisMap) || !["length","height","width"].every(key => ["x","y","z"].includes(axisMap[key])) ||
      new Set(["length","height","width"].map(key => axisMap[key])).size !== 3) {
    throw new TypeError("axisMap must map length, height and width to three unique model axes x/y/z.");
  }
  return {
    policyVersion: TEC9_REFERENCE_POLICY_VERSION,
    modelId,
    referenceIds: [...analysis.referenceIds],
    lengthMm,
    axisMap: { length: axisMap.length, height: axisMap.height, width: axisMap.width },
    coordinateFrame: "right-handed",
    alignedAt: new Date().toISOString(),
    status: "reference-planes-and-scale-aligned"
  };
}

export function fingerprintTec9Geometry(meshes = []) {
  if (!Array.isArray(meshes)) throw new TypeError("A mesh list is required for a geometry fingerprint.");
  // An empty scene is a valid pre-geometry baseline for the first Blockout mesh.
  // Snapshot/acceptance still require exact post-authoring signatures and evidence.
  let hash = 2166136261;
  const feed = value => {
    const text = String(value);
    for (let i=0;i<text.length;i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash,16777619); }
  };
  const ordered = [...meshes].filter(mesh => mesh && !mesh.isDisposed?.() && mesh.isVisible !== false)
    .sort((a,b) => String(a.name).localeCompare(String(b.name)));
  for (const mesh of ordered) {
    feed(mesh.name || "unnamed");
    const positions = mesh.getVerticesData?.("position") || [];
    const indices = mesh.getIndices?.() || [];
    feed(positions.length); feed(indices.length);
    for (const value of positions) feed(Number.isFinite(value) ? Math.round(value*1e6) : "invalid");
    for (const value of indices) feed(value);
  }
  return "tec9-geometry-fnv1a-" + (hash >>> 0).toString(16).padStart(8,"0");
}

export function fingerprintTec9GeometryIfPresent(meshes = []) {
  return Array.isArray(meshes) && meshes.length ? fingerprintTec9Geometry(meshes) : null;
}

export function getTec9ReferenceComparisonOptions(viewId) {
  if (viewId === "tec9-original-left") return { threshold: 26, size: 192, ignoreStartFraction: 0.18 };
  if (viewId === "tec9-original-right") return { threshold: 26, size: 192, flipReferenceX: true };
  throw new Error("Unknown TEC-9 profile reference: " + viewId);
}

export function getTec9ProfileCameraAlpha(viewId) {
  if (viewId === "tec9-original-left") return Math.PI * 1.5;
  if (viewId === "tec9-original-right") return Math.PI / 2;
  throw new Error("Unknown TEC-9 profile camera: " + viewId);
}

export function createTec9ReferenceVerification({ modelId, scope, analysis, alignment, approvedViewIds, notes, geometrySignature } = {}) {
  if (!tec9(modelId) || analysis?.modelId !== modelId || alignment?.modelId !== modelId ||
      analysis?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION || alignment?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION) {
    throw new Error("Нельзя сверить модель: отсутствует анализ или привязка референсов этого проекта.");
  }
  if (!["blockout","high-poly","final"].includes(scope)) throw new RangeError("Verification scope must be blockout, high-poly or final.");
  if (!exactViews(approvedViewIds)) throw new Error("Нужно проверить оба обязательных ракурса: левый и правый.");
  if (!plain(notes) || !TEC9_REQUIRED_REFERENCE_VIEWS.every(id => nonempty(notes[id]))) {
    throw new Error("Для каждого ракурса требуется отдельная запись результата визуального сравнения.");
  }
  if (!nonempty(geometrySignature)) throw new TypeError("A current geometry signature is required.");
  return {
    policyVersion: TEC9_REFERENCE_POLICY_VERSION,
    modelId,
    scope,
    approvedViewIds: [...TEC9_REQUIRED_REFERENCE_VIEWS],
    notes: Object.fromEntries(TEC9_REQUIRED_REFERENCE_VIEWS.map(id => [id, notes[id].trim()])),
    geometrySignature,
    approved: true,
    verifiedAt: new Date().toISOString(),
    basis: "explicit-reference-view-review"
  };
}


export function createTec9SilhouetteEvidence({ modelId, scope, analysis, alignment, geometrySignature, comparisons } = {}) {
  if (!tec9(modelId) || analysis?.modelId !== modelId || alignment?.modelId !== modelId ||
      analysis?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION || alignment?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION) {
    throw new Error("Сначала выполни REFERENCE.ANALYZE и REFERENCE.ALIGN для этого проекта TEC-9.");
  }
  if (!["blockout","high-poly","final"].includes(scope)) throw new RangeError("Silhouette scope must be blockout, high-poly or final.");
  if (!nonempty(geometrySignature)) throw new TypeError("A current geometry signature is required.");
  if (!Array.isArray(comparisons) || comparisons.length !== 2 ||
      !TEC9_REQUIRED_REFERENCE_VIEWS.every(id => comparisons.some(item => item?.viewId === id))) {
    throw new Error("Автосверка должна содержать оба профильных ракурса TEC-9.");
  }
  const normalized = comparisons.map(item => {
    if (!Number.isFinite(item.iou) || item.iou < 0 || item.iou > 1) throw new RangeError("Silhouette IoU must be between 0 and 1.");
    return { viewId: item.viewId, iou: item.iou, percent: Math.round(item.iou * 1000) / 10,
      referenceMissingPercent: Number(item.referenceMissingPercent) || 0,
      excessSilhouettePercent: Number(item.excessSilhouettePercent) || 0,
      verdict: item.verdict || (item.iou >= .88 ? "strong-match" : item.iou >= .72 ? "review" : "reject") };
  });
  const minIoU = Math.min(...normalized.map(item => item.iou));
  return {
    policyVersion: TEC9_REFERENCE_POLICY_VERSION, modelId, scope,
    geometrySignature, requiredViewIds: [...TEC9_REQUIRED_REFERENCE_VIEWS],
    comparisons: normalized, minIoU, threshold: .72,
    approved: normalized.every(item => item.iou >= .72),
    checkedAt: new Date().toISOString(),
    basis: "automated-registered-silhouette-iou"
  };
}

export function assertTec9ReferenceFirstAllowed({ modelId, op, evidence = {}, geometrySignature = null } = {}) {
  if (!tec9(modelId)) return { allowed: true, required: false };
  const analysis = evidence.referenceAnalysis;
  const alignment = evidence.referenceAlignment;
  if (TEC9_GEOMETRY_MUTATION_OPS.includes(op) || op === "MFG.BLOCKOUT.SAVE" || op === "MFG.HIGH_POLY.SAVE") {
    if (analysis?.modelId !== modelId || analysis?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION) {
      throw new Error("TEC-9 заблокирован: сначала REFERENCE.ANALYZE по реальным фотографиям.");
    }
    if (alignment?.modelId !== modelId || alignment?.policyVersion !== TEC9_REFERENCE_POLICY_VERSION) {
      throw new Error("TEC-9 заблокирован: сначала REFERENCE.ALIGN с измеренным масштабом и осями.");
    }
  }
  if (op === "MFG.BLOCKOUT.SAVE" || op === "MFG.HIGH_POLY.SAVE") {
    const scope = op === "MFG.BLOCKOUT.SAVE" ? "blockout" : "high-poly";
    const verification = evidence.referenceVerifications?.[scope];
    const silhouette = evidence.referenceSilhouetteChecks?.[scope];
    if (silhouette?.approved !== true || silhouette.modelId !== modelId ||
        silhouette.geometrySignature !== geometrySignature || silhouette.requiredViewIds?.length !== 2) {
      throw new Error("TEC-9 заблокирован: сначала REFERENCE.SILHOUETTE.CHECK по обоим фото; минимальный IoU должен быть не ниже 72%.");
    }
    if (verification?.approved !== true || verification.modelId !== modelId ||
        verification.geometrySignature !== geometrySignature) {
      throw new Error("TEC-9 заблокирован: текущая геометрия не прошла REFERENCE.VERIFY для этапа " + scope + ".");
    }
  }
  if (op === "MFG.HIGH_POLY.SAVE" && (evidence.referenceVerifications?.blockout?.approved !== true || evidence.blockoutSnapshot?.referenceGeometrySignature !== evidence.referenceVerifications?.blockout?.geometrySignature)) {
    throw new Error("TEC-9 заблокирован: Blockout должен иметь отдельную сверку с референсами.");
  }
  if (op === "accept_artifact") {
    const verification = evidence.referenceVerifications?.final;
    const silhouette = evidence.referenceSilhouetteChecks?.final;
    if (silhouette?.approved !== true || silhouette.modelId !== modelId ||
        silhouette.geometrySignature !== geometrySignature || silhouette.requiredViewIds?.length !== 2) {
      throw new Error("TEC-9 нельзя принять: финальная геометрия не прошла REFERENCE.SILHOUETTE.CHECK по обоим фото с IoU не ниже 72%.");
    }
    if (verification?.approved !== true || verification.modelId !== modelId ||
        verification.geometrySignature !== geometrySignature) {
      throw new Error("TEC-9 нельзя принять: финальная геометрия не прошла REFERENCE.VERIFY.");
    }
  }
  return { allowed: true, required: true };
}

export function isTec9ReferenceWorkflowComplete(evidence = {}, modelId, geometrySignature = null) {
  const verification = evidence.referenceVerifications?.final;
  const silhouette = evidence.referenceSilhouetteChecks?.final;
  return evidence.referenceAnalysis?.modelId === modelId &&
    evidence.referenceAlignment?.modelId === modelId &&
    silhouette?.approved === true &&
    silhouette.modelId === modelId &&
    silhouette.geometrySignature === geometrySignature &&
    silhouette.requiredViewIds?.length === 2 &&
    verification?.approved === true &&
    verification.modelId === modelId &&
    verification.geometrySignature === geometrySignature;
}
