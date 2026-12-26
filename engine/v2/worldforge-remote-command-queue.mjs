import {validateRemoteCommandEnvelope,createRemoteResultPath,createRemoteResultEnvelope} from "./worldforge-inspection-bridge.mjs";

const PROJECT_ID=/^[a-z0-9][a-z0-9._-]{1,79}$/i;

export function validateRemoteCommandForRunner(envelope,{capabilities,projectIds=[],now=Date.now()}={}){
 const checked=validateRemoteCommandEnvelope(envelope,{capabilities,now});
 if(!checked.valid)return checked;
 const projectId=envelope.targetProjectId.startsWith("shared:")?envelope.targetProjectId.slice("shared:".length):envelope.targetProjectId;
 if(!PROJECT_ID.test(projectId))return {valid:false,reason:"Project ID is not supported by the pinned runner."};
 if(!projectIds.includes(projectId))return {valid:false,reason:"Target project does not exist in the shared Modeler library."};
 const forbidden=new Set(["PROJECT.CREATE","PROJECT.OPEN_SHARED","PROJECT.CHECKPOINT.RESTORE"]);
 const containsForbidden=command=>command?.op==="BATCH.RUN"?Array.isArray(command.commands)&&command.commands.some(containsForbidden):forbidden.has(command?.op);
 if(containsForbidden(envelope.command))return {valid:false,reason:"Remote mailbox commands cannot create, switch, or restore project identity; use the dedicated project workflow."};
 return {valid:true,reason:null,projectId,resultPath:createRemoteResultPath(envelope.commandId)};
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
