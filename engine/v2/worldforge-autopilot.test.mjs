import test from "node:test";
import assert from "node:assert/strict";
import {resolveWorldForgeAutopilot,isWorldForgeActionAllowed,filterWorldForgeAutopilotPlan,WORLDFORGE_AUTOPILOT_STAGES} from "./worldforge-autopilot.mjs";

test("autopilot exposes only the first incomplete stage",()=>{
 const state=resolveWorldForgeAutopilot({passed:{method:true,references:true,blockout:true}});
 assert.equal(state.currentStage,"high-poly");
 assert.equal(state.currentStageLabel,"High Poly Master");
 assert.deepEqual(state.allowedActions,["verify_mfg_high_poly"]);
 assert.equal(isWorldForgeActionAllowed(state,"create_mfg_low_poly"),false);
 assert.equal(isWorldForgeActionAllowed(state,"verify_mfg_high_poly"),true);
});
test("unsupported bake maps keep downstream stages locked",()=>{
 const state=resolveWorldForgeAutopilot({passed:{method:true,references:true,blockout:true,"high-poly":true,"low-poly":true,topology:true,uv:true}});
 assert.equal(state.currentStage,"bake");
 assert.equal(isWorldForgeActionAllowed(state,"inspect_mfg_pbr"),false);
 assert.equal(isWorldForgeActionAllowed(state,"publish_current_model"),false);
});
test("all stages must pass before completion",()=>{
 const passed=Object.fromEntries(WORLDFORGE_AUTOPILOT_STAGES.map(stage=>[stage.id,true]));
 const state=resolveWorldForgeAutopilot({passed});
 assert.equal(state.complete,true);
 assert.equal(state.currentStage,"complete");
 assert.equal(state.completed,state.total);
});
test("a failed earlier stage rolls the workflow back",()=>{
 const state=resolveWorldForgeAutopilot({passed:{method:true,references:true,blockout:true,"high-poly":true,"low-poly":true,topology:true,uv:false,bake:true,pbr:true}});
 assert.equal(state.currentStage,"uv");
 assert.deepEqual(state.allowedActions,["validate_mfg_uv"]);
});

test("resume filters completed stages and never replaces an active model",()=>{
 const state=resolveWorldForgeAutopilot({passed:{method:true,references:true,blockout:true,"high-poly":true}});
 const plan=[{tool:"inspect_workspace"},{tool:"select_authored_specialist",arguments:{modelId:"tec9"}},{tool:"select_mfg_method"},{tool:"verify_mfg_references"},{tool:"verify_mfg_blockout"},{tool:"verify_mfg_high_poly"},{tool:"create_mfg_low_poly"},{tool:"accept_artifact"}];
 const filtered=filterWorldForgeAutopilotPlan(plan,state,{activeModelId:"tec9",requestedModelId:"tec9"});
 assert.equal(filtered.ok,true);
 assert.deepEqual(filtered.plan.map(step=>step.tool),["inspect_workspace","create_mfg_low_poly","accept_artifact"]);
 const mismatch=filterWorldForgeAutopilotPlan(plan,state,{activeModelId:"tec9",requestedModelId:"p90"});
 assert.equal(mismatch.ok,false);
});
