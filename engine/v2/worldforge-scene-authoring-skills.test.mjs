import test from "node:test";
import assert from "node:assert/strict";
import { interpretWorldForgeDescription } from "./worldforge-gamer-language.mjs";
import { buildWorldForgeGraduationWorkOrder } from "./worldforge-graduation-contract.mjs";
import { WORLD_FORGE_SCENE_SKILL_IDS, compileWorldForgeSceneAuthoringPlan } from "./worldforge-scene-authoring-skills.mjs";
import { validateWorldForgeCommand } from "./worldforge-command-database.mjs";

function compile(prompt, planId) {
  const semanticInterpretation=interpretWorldForgeDescription(prompt);
  const workOrder=buildWorldForgeGraduationWorkOrder(semanticInterpretation,{availableSkills:WORLD_FORGE_SCENE_SKILL_IDS});
  return {semanticInterpretation,workOrder,plan:compileWorldForgeSceneAuthoringPlan({semanticInterpretation,workOrder,planId})};
}
test("library skill authors a real room shell, windows, shelves, desks and chairs as typed indexed meshes",()=>{
 const {workOrder,plan}=compile("Создай библиотеку с большим читальным залом, книжными стеллажами, столами и стульями","library-test");
 assert.equal(workOrder.status,"ready_for_authoring");
 assert.equal(plan.status,"ready");
 assert.ok(plan.expected.meshCount>=45);
 assert.ok(plan.commands.some(c=>c.op==="GEOMETRY.CREATE_MESH"&&c.name==="library_floor"));
 assert.ok(plan.commands.some(c=>c.op==="SCENE.COMPONENT.ATTACH"&&c.metadata?.conceptId==="architecture.bookcase"));
 assert.ok(plan.commands.every(c=>c.op!=="GEOMETRY.CREATE_MESH"||(c.positions.length>=9&&c.indices.length>=3)));
 assert.equal(plan.geometryGenerated,false);
});
test("courtyard skill enforces a one-storey layout with four distinct houses and pedestrian paths",()=>{
 const {workOrder,plan}=compile("Построй жилой двор с одноэтажными зданиями, дорожками, деревьями, газонами и скамейками","courtyard-test");
 assert.equal(workOrder.status,"ready_for_authoring");
 assert.equal(plan.status,"ready");
 assert.ok(plan.commands.some(c=>c.op==="GEOMETRY.CREATE_MESH"&&c.name==="courtyard_house_north_roof_slope_L"));
 assert.equal(plan.expected.meshNames.filter(n=>n.includes("courtyard_house_")&&n.endsWith("_foundation")).length,4);
 assert.ok(plan.expected.meshNames.includes("courtyard_main_walk"));
 assert.ok(plan.commands.filter(c=>c.op==="GEOMETRY.CREATE_MESH").every(c=>c.positions.every(Number.isFinite)));
});
test("RPG village skill authors distinct tavern, smithy, houses, square, river and bridge",()=>{
 const {workOrder,plan}=compile("Создай RPG-деревню с таверной, кузницей, жилыми домами, центральной площадью, рекой и мостом","rpg-test");
 assert.equal(workOrder.status,"ready_for_authoring");
 assert.equal(plan.status,"ready");
 for(const name of ["village_tavern_roof_slope_L","village_smithy_forge","village_square","village_river","village_bridge_deck"]) assert.ok(plan.expected.meshNames.includes(name),name);
 assert.ok(plan.expected.meshCount>=70);
});
test("unsupported scene requests fail closed and never emit placeholder meshes",()=>{
 const semanticInterpretation=interpretWorldForgeDescription("Создай огромный космический корабль");
 const workOrder=buildWorldForgeGraduationWorkOrder(semanticInterpretation,{availableSkills:WORLD_FORGE_SCENE_SKILL_IDS});
 const plan=compileWorldForgeSceneAuthoringPlan({semanticInterpretation,workOrder});
 assert.equal(plan.status,"blocked");
 assert.equal(plan.commands.length,0);
});
test("all scene geometry stays within typed command budgets and unique scene IDs",()=>{
 for(const [prompt,id] of [
  ["Создай библиотеку с читальным залом","library"],
  ["Построй жилой двор с одноэтажными домами","yard"],
  ["Создай RPG-деревню с таверной и кузницей","village"]
 ]){
  const {plan}=compile(prompt,id);
  const meshCommands=plan.commands.filter(c=>c.op==="GEOMETRY.CREATE_MESH");
  const names=meshCommands.map(c=>c.name); const duplicates=names.filter((name,index)=>names.indexOf(name)!==index); assert.equal(new Set(names).size,meshCommands.length, "duplicate mesh names: "+duplicates.join(", "));
  assert.ok(meshCommands.every(c=>c.positions.length/3<=20000&&c.indices.length/3<=40000));
  assert.equal(plan.commands.filter(c=>c.op==="SCENE.OBJECT.CREATE").length,plan.expected.objectCount);
  assert.equal(plan.commands.filter(c=>c.op==="SCENE.COMPONENT.ATTACH").length,plan.expected.meshCount);
 }
});

test("every compiled scene mutation is accepted by the canonical WorldForge command schema",()=>{
 for(const [prompt,id] of [
  ["Создай библиотеку с читальным залом","schema-library"],
  ["Построй жилой двор с одноэтажными домами","schema-yard"],
  ["Создай RPG-деревню с таверной и кузницей","schema-village"]
 ]){
  const {plan}=compile(prompt,id);
  assert.equal(plan.status,"ready");
  for(const command of plan.commands) assert.doesNotThrow(()=>validateWorldForgeCommand(command),command.op+" "+(command.name||command.objectId||""));
 }
});


test("RPG layout solver applies bound tavern, smithy, square and river relations",()=>{
 const {workOrder,plan}=compile("Создай RPG-деревню с таверной напротив кузницы, кузница рядом с площадью, река за деревней","relation-layout");
 assert.equal(workOrder.status,"ready_for_authoring");
 assert.equal(plan.status,"ready");
 assert.equal(plan.expected.spatialRelations.length,3);
 assert.ok(plan.expected.spatialRelations.some(item=>item.type==="opposite"&&item.sourceConceptId==="architecture.tavern"&&item.targetConceptId==="architecture.smithy"));
 assert.ok(plan.expected.spatialRelations.some(item=>item.type==="near"&&item.sourceConceptId==="architecture.smithy"&&item.targetConceptId==="environment.square"));
 assert.ok(plan.expected.spatialRelations.some(item=>item.type==="behind"&&item.sourceConceptId==="environment.river"&&item.targetConceptId==="environment.village"));
});
test("RPG layout compiler blocks unsupported spatial relations rather than guessing positions",()=>{
 const semanticInterpretation=interpretWorldForgeDescription("Создай деревню с кузницей над рекой");
 const workOrder=buildWorldForgeGraduationWorkOrder(semanticInterpretation,{availableSkills:WORLD_FORGE_SCENE_SKILL_IDS});
 const plan=compileWorldForgeSceneAuthoringPlan({semanticInterpretation,workOrder,planId:"unsupported-layout"});
 assert.equal(plan.status,"blocked");
 assert.equal(plan.commands.length,0);
});


test("scene object and component IDs are unique, bounded and globally disjoint",()=>{
 const {plan}=compile("Построй жилой двор с одноэтажными домами","id-safety");
 const objectIds=plan.commands.filter(c=>c.op==="SCENE.OBJECT.CREATE").map(c=>c.objectId);
 const componentIds=plan.commands.filter(c=>c.op==="SCENE.COMPONENT.ATTACH").map(c=>c.componentId);
 const all=[...objectIds,...componentIds];
 assert.equal(new Set(all).size,all.length);
 assert.ok(all.every(id=>id.length<=72&&/^[a-z0-9][a-z0-9._-]*$/i.test(id)));
});
