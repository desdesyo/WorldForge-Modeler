import { validateWorldForgeBlueprint } from './worldforge-blueprint.mjs';

export const WORLDFORGE_ARTIFACT_VERSION = 1;
export const WORLDFORGE_ARTIFACT_KINDS = Object.freeze(['terrain','structure','model','material']);
const finite = Number.isFinite;
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const axes = ['x','y','z'];
const clone = value => JSON.parse(JSON.stringify(value));

export function createWorldForgeArtifact({
  id, kind, name, sourceIds = [], units = 'm', coordinateSystem = 'author-xyz',
  bounds, pivot = {x:0,y:0,z:0}, dependencies = [], metrics = {}, validation = {passed:false,issues:['not-validated']},
  payload = {}
} = {}) {
  if (!bounds) throw new TypeError('Artifact bounds must be finite ordered XYZ values.');
  const artifact = {format:'solo-worldforge-artifact',version:WORLDFORGE_ARTIFACT_VERSION,id,kind,name,sourceIds:[...sourceIds],units,coordinateSystem,bounds:clone(bounds),pivot:clone(pivot),dependencies:[...dependencies],metrics:clone(metrics),validation:clone(validation),payload:clone(payload)};
  return validateWorldForgeArtifact(artifact);
}

export function validateWorldForgeArtifact(artifact, {blueprint = null} = {}) {
  if (!plain(artifact) || artifact.format !== 'solo-worldforge-artifact' || artifact.version !== WORLDFORGE_ARTIFACT_VERSION) throw new TypeError('Unsupported WorldForge artifact contract.');
  if (typeof artifact.id !== 'string' || !artifact.id.trim() || !WORLDFORGE_ARTIFACT_KINDS.includes(artifact.kind) || typeof artifact.name !== 'string' || !artifact.name.trim()) throw new TypeError('Artifact id, supported kind and name are required.');
  if (!Array.isArray(artifact.sourceIds) || !Array.isArray(artifact.dependencies) || !Array.isArray(artifact.validation?.issues) || typeof artifact.validation.passed !== 'boolean') throw new TypeError('Artifact provenance, dependencies and validation are required.');
  if (artifact.coordinateSystem !== 'author-xyz') throw new TypeError('Artifacts must use canonical author XYZ coordinates.');
  if (!plain(artifact.bounds) || !plain(artifact.bounds.min) || !plain(artifact.bounds.max) || !axes.every(k=>finite(artifact.bounds.min[k])&&finite(artifact.bounds.max[k])&&artifact.bounds.max[k]>=artifact.bounds.min[k])) throw new TypeError('Artifact bounds must be finite ordered XYZ values.');
  if (!plain(artifact.pivot) || !axes.every(k=>finite(artifact.pivot[k]))) throw new TypeError('Artifact pivot must be finite XYZ.');
  if (!plain(artifact.payload) || !plain(artifact.metrics)) throw new TypeError('Artifact payload and metrics must be objects.');
  if (blueprint) {
    validateWorldForgeBlueprint(blueprint);
    const sourceIds = new Set(blueprint.sources.map(source=>source.id));
    for (const sourceId of artifact.sourceIds) if (!sourceIds.has(sourceId)) throw new TypeError('Artifact references unknown Blueprint source: '+sourceId);
    const entityIds = new Set(blueprint.entities.map(entity=>entity.id));
    for (const dependency of artifact.dependencies) if (!entityIds.has(dependency)) throw new TypeError('Artifact references unknown Blueprint entity: '+dependency);
  }
  return artifact;
}

export function validateWorldForgeArtifactSet(artifacts, options = {}) {
  if (!Array.isArray(artifacts)) throw new TypeError('Artifacts must be an array.');
  const ids = new Set();
  for (const artifact of artifacts) {
    validateWorldForgeArtifact(artifact, options);
    if (ids.has(artifact.id)) throw new TypeError('Duplicate artifact id: '+artifact.id);
    ids.add(artifact.id);
  }
  return artifacts;
}
