// Fail-closed execution coordinator for registered WorldForge scene skills.
const ALLOWED = new Set(["SCENE.OBJECT.CREATE","GEOMETRY.CREATE_MESH","SCENE.COMPONENT.ATTACH"]);
export async function executeWorldForgeSceneAuthoringPlan(plan,{execute,maxCommands=512}={}) {
  if(typeof execute!=="function") throw new TypeError("A typed WorldForge command executor is required.");
  if(!plan||plan.schema!=="solo.worldforge.scene-authoring-plan/v1"||plan.status!=="ready") throw new TypeError("A ready WorldForge scene authoring plan is required.");
  if(!Array.isArray(plan.commands)||!plan.commands.length||plan.commands.length>maxCommands) throw new RangeError("Scene authoring command count is empty or exceeds the execution limit.");
  if(!Number.isInteger(plan.expected?.meshCount)||plan.expected.meshCount<1||!Array.isArray(plan.expected.meshNames)) throw new TypeError("Scene plan is missing expected mesh evidence.");
  for(const command of plan.commands) if(!ALLOWED.has(command?.op)) throw new TypeError("Scene skill attempted an unapproved command: "+String(command?.op));
  const results=[],createdMeshes=[];
  for(let index=0;index<plan.commands.length;index++){
    const command=plan.commands[index];
    try{
      const result=await execute(command);
      if(!result||result.ok!==true) throw new Error(result?.error||"Typed command did not confirm success.");
      if(command.op==="GEOMETRY.CREATE_MESH"){
        if(result.command!=="GEOMETRY.CREATE_MESH"||result.name!==command.name||!Number.isInteger(result.vertices)||result.vertices<3||!Number.isInteger(result.triangles)||result.triangles<1) throw new Error("Geometry command returned no verifiable created-mesh receipt.");
        createdMeshes.push({name:result.name,vertices:result.vertices,triangles:result.triangles,meshId:result.meshId});
      }
      results.push({index,op:command.op,result});
    }catch(error){
      return {status:"partial_failure",completed:false,geometryGenerated:createdMeshes.length>0,typedCommandsOnly:true,
        completedCommandCount:results.length,createdMeshes,failedCommand:{index,op:command.op,name:command.name||null},
        error:error?.message||String(error),results,completionClaimAllowed:false};
    }
  }
  const expectedNames=plan.expected.meshNames;
  const actualNames=createdMeshes.map(item=>item.name);
  const missing=expectedNames.filter(name=>!actualNames.includes(name));
  const unexpected=actualNames.filter(name=>!expectedNames.includes(name));
  if(missing.length||unexpected.length||createdMeshes.length!==plan.expected.meshCount){
    return {status:"failed_contract",completed:false,geometryGenerated:createdMeshes.length>0,typedCommandsOnly:true,
      completedCommandCount:results.length,createdMeshes,missing,unexpected,results,completionClaimAllowed:false};
  }
  let sceneInspection,audit;
  try{
    sceneInspection=await execute({op:"SCENE.INSPECT"});
    audit=await execute({op:"AUDIT.GEOMETRY",target:"all"});
  }catch(error){
    return {status:"evidence_failed",completed:false,geometryGenerated:true,typedCommandsOnly:true,createdMeshes,results,
      error:error?.message||String(error),completionClaimAllowed:false};
  }
  const sceneCounts=sceneInspection?.counts||sceneInspection;
  const scenePassed=sceneInspection?.ok===true &&
    Number.isInteger(sceneCounts.objectCount) && sceneCounts.objectCount>=plan.expected.objectCount &&
    Number.isInteger(sceneCounts.componentCount) && sceneCounts.componentCount>=plan.expected.meshCount;
  const geometryPassed=audit?.ok===true&&audit.passed===true&&Array.isArray(audit.reports)&&
    audit.reports.length>=plan.expected.meshCount&&audit.reports.every(item=>item.passed===true);
  return {
    status:scenePassed&&geometryPassed?"authored_awaiting_visual_review":"evidence_failed",
    completed:scenePassed&&geometryPassed,
    geometryGenerated:true,
    typedCommandsOnly:true,
    createdMeshes,
    sceneReport:{passed:scenePassed,inspection:sceneInspection},
    geometryReport:{passed:geometryPassed,audit},
    commandResults:results,
    completionClaimAllowed:false,
    blockers:[...(scenePassed?[]:["Scene graph inspection did not confirm expected object/component counts."]),
      ...(geometryPassed?[]:["Live geometry audit did not pass for every created mesh."])]
  };
}
