import {validateRemoteCommandEnvelope,createRemoteResultPath,createRemoteResultEnvelope} from "./worldforge-inspection-bridge.mjs";

const PROJECT_ID=/^[a-z0-9][a-z0-9._-]{1,79}$/i;

export function validateRemoteCommandForRunner(envelope,{capabilities,projectIds=[],now=Date.now()}={}){
 const checked=validateRemoteCommandEnvelope(envelope,{capabilities,now});
 if(!checked.valid)return checked;
 if(!PROJECT_ID.test(envelope.targetProjectId))return {valid:false,reason:"Project ID is not supported by the pinned runner."};
 if(!projectIds.includes(envelope.targetProjectId))return {valid:false,reason:"Target project does not exist in the shared Modeler library."};
 if(envelope.command.op==="PROJECT.CREATE")return {valid:false,reason:"Remote mailbox commands edit an existing shared project; project creation uses the separate creation workflow."};
 return {valid:true,reason:null,resultPath:createRemoteResultPath(envelope.commandId)};
}

export function createRemoteCommandCompletion({envelope,runnerSummary=null,error=null,startedAt,completedAt=new Date().toISOString()}={}){
 if(!envelope||typeof envelope!=="object")throw new TypeError("A remote command envelope is required.");
 const passed=!error&&["command-saved-to-main","command-readonly-passed"].includes(runnerSummary?.status);
 return createRemoteResultEnvelope({
  commandId:envelope.commandId,
  targetProjectId:envelope.targetProjectId,
  command:envelope.command,
  result:passed?runnerSummary.result??{status:runnerSummary.status,version:runnerSummary.version??null}:runnerSummary,
  error:error||(!passed?(runnerSummary?.error||"WorldForge runner did not report a verified command completion."):null),
  status:passed?"completed":"failed",
  startedAt,
  completedAt
 });
}
