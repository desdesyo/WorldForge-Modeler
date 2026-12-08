import { validateWorldForgeBlueprint, getBlueprintBuildReadiness } from './worldforge-blueprint.mjs';
import { validateWorldForgeArtifactSet } from './worldforge-artifact-contracts.mjs';

const finite = Number.isFinite;
const clone = value => JSON.parse(JSON.stringify(value));

/** Deterministic assembly: no geometry generation, coordinate correction or placement guessing. */
export function assembleWorldForgeScene({blueprint,artifacts=[],name=blueprint?.name+' assembled scene'}={}) {
  const readiness=getBlueprintBuildReadiness(blueprint);
  if(!readiness.ready) throw new Error('Blueprint is not build-ready: '+readiness.reason);
  validateWorldForgeArtifactSet(artifacts,{blueprint});
  const byId=new Map(artifacts.map(item=>[item.id,item]));
  const placements=blueprint.entities.filter(entity=>entity.position).map(entity=>{
    const artifactId=entity.artifactId||entity.properties?.artifactId||null;
    if(artifactId&&!byId.has(artifactId))throw new Error('Entity '+entity.id+' references missing artifact '+artifactId);
    return {entityId:entity.id,kind:entity.kind,position:clone(entity.position),artifactId,properties:clone(entity.properties||{}),parameterSources:clone(entity.parameterSources||{})};
  });
  for(const artifact of artifacts)for(const dependency of artifact.dependencies){
    if(!blueprint.entities.some(entity=>entity.id===dependency))throw new Error('Unresolved artifact dependency '+dependency);
  }
  const scene={format:'solo-worldforge-assembled-scene',version:1,name:String(name),blueprintId:blueprint.id,blueprintVersion:blueprint.version,coordinateSystem:'author-xyz',bounds:clone(blueprint.bounds),blueprint:clone(blueprint),artifacts:clone(artifacts),placements,assembly:{deterministic:true,artifactOrder:artifacts.map(item=>item.id),entityOrder:placements.map(item=>item.entityId)}};
  return validateAssembledWorldForgeScene(scene);
}

export function validateAssembledWorldForgeScene(scene) {
  if(!scene||scene.format!=='solo-worldforge-assembled-scene'||scene.version!==1||scene.coordinateSystem!=='author-xyz'||!Array.isArray(scene.artifacts)||!Array.isArray(scene.placements))throw new TypeError('Invalid assembled WorldForge scene.');
  validateWorldForgeBlueprint(scene.blueprint);
  if(scene.blueprint.id!==scene.blueprintId)throw new Error('Assembled scene Blueprint identity mismatch.');
  const entityIds=new Set(scene.blueprint.entities.map(entity=>entity.id));
  for(const placement of scene.placements){
    if(!entityIds.has(placement.entityId)||!placement.position||!['x','y','z'].every(k=>finite(placement.position[k])))throw new Error('Invalid assembled placement: '+placement.entityId);
  }
  return scene;
}
