import test from "node:test";
import assert from "node:assert/strict";
import {validateRemoteCommandForRunner,createRemoteCommandCompletion} from "./worldforge-remote-command-queue.mjs";

const envelope={schema:"solo.worldforge.remote-command/v1",status:"pending",commandId:"cmd_20261227_001",targetProjectId:"knife-01",command:{op:"MODEL.INSPECT"}};
const capabilities={"MODEL.INSPECT":{status:"implemented",mutates:false},"PROJECT.CREATE":{status:"implemented",mutates:true}};

test("remote command requires an existing project and implemented typed operation",()=>{
 const direct=validateRemoteCommandForRunner(envelope,{capabilities,projectIds:["knife-01"]});
 assert.equal(direct.valid,true);
 assert.equal(direct.projectId,"knife-01");
 const shared=validateRemoteCommandForRunner({...envelope,targetProjectId:"shared:knife-01"},{capabilities,projectIds:["knife-01"]});
 assert.equal(shared.valid,true);
 assert.equal(shared.projectId,"knife-01");
 assert.match(validateRemoteCommandForRunner(envelope,{capabilities,projectIds:[]}).reason,/does not exist/);
 assert.match(validateRemoteCommandForRunner({...envelope,command:{op:"DELETE.ALL"}},{capabilities,projectIds:["knife-01"]}).reason,/не зарегистрирована/);
});

test("remote command rejects unsafe project IDs and project creation",()=>{
 assert.equal(validateRemoteCommandForRunner({...envelope,targetProjectId:"../main"},{capabilities,projectIds:["../main"]}).valid,false);
 assert.match(validateRemoteCommandForRunner({...envelope,command:{op:"PROJECT.CREATE"}},{capabilities,projectIds:["knife-01"]}).reason,/cannot create, switch, or restore/);
 const batch={op:"BATCH.RUN",commands:[{op:"MODEL.INSPECT"},{op:"PROJECT.OPEN_SHARED",projectId:"other"}]};
 const batchCapabilities={...capabilities,"BATCH.RUN":{status:"implemented",mutates:true},"PROJECT.OPEN_SHARED":{status:"implemented",mutates:true}};
 assert.match(validateRemoteCommandForRunner({...envelope,command:batch},{capabilities:batchCapabilities,projectIds:["knife-01"]}).reason,/cannot create, switch, or restore/);
});

test("remote command completion distinguishes verified success from failure",()=>{
 const success=createRemoteCommandCompletion({envelope,runnerSummary:{status:"command-readonly-passed",result:{meshes:2}},startedAt:"2026-12-27T00:00:00Z",completedAt:"2026-12-27T00:00:01Z"});
 assert.equal(success.status,"completed");
 assert.deepEqual(success.result,{meshes:2});
 const failure=createRemoteCommandCompletion({envelope,runnerSummary:{status:"failed",error:"Browser startup timeout"}});
 assert.equal(failure.status,"failed");
 assert.match(failure.error,/timeout/);
});
