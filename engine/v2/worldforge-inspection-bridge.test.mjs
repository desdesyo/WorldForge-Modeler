import test from "node:test";
import assert from "node:assert/strict";
import {createInspectionEnvelope,encodeUtf8Base64,createInspectionReportPath,validateRemoteCommandEnvelope,createRemoteResultPath,createRemoteResultEnvelope} from "./worldforge-inspection-bridge.mjs";

test("inspection envelope preserves full report and selected project identity",()=>{
 const report={meshes:[{name:"рукоять"}],passed:true};
 assert.deepEqual(createInspectionEnvelope({projectId:"shared:knife-01",report,checkedAt:"2026-12-11T00:00:00.000Z"}),{schema:"solo.worldforge.model-inspection/v1",projectId:"shared:knife-01",modelId:"shared:knife-01",command:"MODEL.INSPECT",checkedAt:"2026-12-11T00:00:00.000Z",report});
});

test("UTF-8 report encoding survives Cyrillic text",()=>{
 const value='{"название":"Наваха","деталей":32}';
 const decoded=atob(encodeUtf8Base64(value));
 const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));
 assert.equal(new TextDecoder().decode(bytes),value);
});

test("report path is safe and project-scoped",()=>{
 assert.equal(createInspectionReportPath("shared:knife-01","20261211T120000000Z"),"logs/model-reports/shared-knife-01-20261211T120000000Z.json");
 assert.throws(()=>createInspectionReportPath("../main","20261211T120000000Z"));
});

test("remote bridge is independent of the currently selected model",()=>{
 const base={schema:"solo.worldforge.remote-command/v1",status:"pending",commandId:"command_12345",targetProjectId:"shared:knife-01",command:{op:"MODEL.INSPECT"}};
 const capabilities={"MODEL.INSPECT":{status:"implemented",mutates:false}};
 assert.equal(validateRemoteCommandEnvelope(base,{capabilities}).valid,true);
 assert.equal(validateRemoteCommandEnvelope(base,{activeProjectId:"some-other-open-model",capabilities}).valid,true);
 assert.equal(validateRemoteCommandEnvelope({...base,targetProjectId:""},{capabilities}).valid,false);
 assert.equal(validateRemoteCommandEnvelope({...base,expiresAt:"2020-01-01T00:00:00Z"},{capabilities}).valid,false);
 assert.equal(validateRemoteCommandEnvelope({...base,command:{op:"DELETE.ALL"}},{capabilities}).valid,false);
});


test("remote result path is command-scoped and rejects unsafe IDs",()=>{
 assert.equal(createRemoteResultPath("command_12345"),"logs/command-bridge/results/command_12345.json");
 assert.throws(()=>createRemoteResultPath("../inbox"));
});

test("remote result envelope carries execution result and failure state",()=>{
 const command={op:"MODEL.INSPECT"};
 assert.deepEqual(createRemoteResultEnvelope({commandId:"command_12345",targetProjectId:"shared:knife-01",command,result:{ok:true},status:"completed",startedAt:"2026-12-11T00:00:00Z",completedAt:"2026-12-11T00:00:02Z"}),{
  schema:"solo.worldforge.remote-result/v1",commandId:"command_12345",targetProjectId:"shared:knife-01",startedAt:"2026-12-11T00:00:00Z",completedAt:"2026-12-11T00:00:02Z",status:"completed",command,result:{ok:true},error:null
 });
 assert.throws(()=>createRemoteResultEnvelope({commandId:"bad",targetProjectId:"shared:knife-01",command}));
});
