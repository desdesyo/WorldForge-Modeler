import test from "node:test";
import assert from "node:assert/strict";
import { interpretWorldForgeDescription } from "./worldforge-gamer-language.mjs";
import { buildWorldForgeGraduationWorkOrder } from "./worldforge-graduation-contract.mjs";
import { WORLD_FORGE_SCENE_SKILL_IDS, compileWorldForgeSceneAuthoringPlan } from "./worldforge-scene-authoring-skills.mjs";
import { executeWorldForgeSceneAuthoringPlan } from "./worldforge-scene-authoring-runner.mjs";

function planLibrary(){
 const semanticInterpretation=interpretWorldForgeDescription("Создай библиотеку с читальным залом и книжными стеллажами");
 const workOrder=buildWorldForgeGraduationWorkOrder(semanticInterpretation,{availableSkills:WORLD_FORGE_SCENE_SKILL_IDS});
 return compileWorldForgeSceneAuthoringPlan({semanticInterpretation,workOrder,planId:"runner-test"});
}
test("runner executes only typed commands and requires exact mesh, scene and geometry evidence",async()=>{
 const plan=planLibrary(),calls=[],names=[];
 const execute=async command=>{
  calls.push(command);
  if(command.op==="GEOMETRY.CREATE_MESH"){names.push(command.name);return {ok:true,command:command.op,name:command.name,meshId:names.length,vertices:command.positions.length/3,triangles:command.indices.length/3};}
  if(command.op==="SCENE.INSPECT")return {ok:true,objectCount:plan.expected.objectCount,componentCount:plan.expected.meshCount,dependencyCount:0};
  if(command.op==="AUDIT.GEOMETRY")return {ok:true,passed:true,reports:names.map(mesh=>({mesh,passed:true,vertices:8,triangles:12}))};
  return {ok:true,command:command.op};
 };
 const result=await executeWorldForgeSceneAuthoringPlan(plan,{execute});
 assert.equal(result.status,"authored_awaiting_visual_review");
 assert.equal(result.completed,true);
 assert.equal(result.geometryGenerated,true);
 assert.equal(result.completionClaimAllowed,false);
 assert.equal(result.createdMeshes.length,plan.expected.meshCount);
 assert.equal(calls.at(-1).op,"AUDIT.GEOMETRY");
});
test("runner stops on first failed typed mutation and does not report completion",async()=>{
 const plan=planLibrary();let calls=0;
 const result=await executeWorldForgeSceneAuthoringPlan(plan,{execute:async command=>{
  calls++;
  if(command.op==="GEOMETRY.CREATE_MESH")return {ok:false,error:"synthetic failure"};
  return {ok:true};
 }});
 assert.equal(result.status,"partial_failure");
 assert.equal(result.completed,false);
 assert.equal(result.completionClaimAllowed,false);
 assert.equal(calls,3);
});
test("runner refuses unregistered commands before execution",async()=>{
 const plan=planLibrary();plan.commands.push({op:"RAW.BABYLON.EXECUTE",source:""});
 let called=false;
 await assert.rejects(()=>executeWorldForgeSceneAuthoringPlan(plan,{execute:async()=>{called=true;return {ok:true};}}),/unapproved command/i);
 assert.equal(called,false);
});


test("runner uses BATCH.RUN while preserving individual mesh receipts and final evidence",async()=>{
 const plan=planLibrary(),names=[],batches=[];
 const executeBatch=async commands=>{
  batches.push(commands.length);
  const results=[];
  for(let index=0;index<commands.length;index++){
   const command=commands[index];
   const result=command.op==="GEOMETRY.CREATE_MESH"
    ? {ok:true,command:command.op,name:command.name,meshId:names.push(command.name),vertices:command.positions.length/3,triangles:command.indices.length/3}
    : {ok:true,command:command.op};
   results.push({index,result});
  }
  return {ok:true,results};
 };
 const execute=async command=>{
  if(command.op==="SCENE.INSPECT")return {ok:true,counts:{objectCount:plan.expected.objectCount,componentCount:plan.expected.meshCount}};
  if(command.op==="AUDIT.GEOMETRY")return {ok:true,passed:true,reports:names.map(mesh=>({mesh,passed:true}))};
  throw new Error("Unexpected non-batched mutation "+command.op);
 };
 const result=await executeWorldForgeSceneAuthoringPlan(plan,{execute,executeBatch,batchSize:48});
 assert.equal(result.completed,true);
 assert.equal(result.createdMeshes.length,plan.expected.meshCount);
 assert.ok(batches.length>1);
 assert.ok(batches.every(size=>size<=64));
});
test("runner reports partial batch completion without inventing receipts",async()=>{
 const plan=planLibrary();let submitted=0;
 const result=await executeWorldForgeSceneAuthoringPlan(plan,{
  execute:async()=>({ok:true}),
  executeBatch:async commands=>{
   submitted++;
   const completed=[];
   for(let index=0;index<commands.length;index++){
    if(commands[index].op==="GEOMETRY.CREATE_MESH")return {ok:false,stoppedAt:index,completed,error:"batch failure"};
    completed.push({index,result:{ok:true,command:commands[index].op}});
   }
   return {ok:true,results:completed};
  }
 });
 assert.equal(result.status,"partial_failure");
 assert.equal(result.completed,false);
 assert.equal(result.geometryGenerated,false);
 assert.equal(submitted,1);
});
