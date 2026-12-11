const COMMAND_ID_PATTERN=/^[A-Za-z0-9_-]{8,80}$/;
const PROJECT_ID_PATTERN=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;

export function createInspectionEnvelope({projectId,report,checkedAt=new Date().toISOString()}={}){
 if(typeof projectId!=="string"||!PROJECT_ID_PATTERN.test(projectId))throw new TypeError("A valid active project ID is required.");
 if(!report||typeof report!=="object"||Array.isArray(report))throw new TypeError("MODEL.INSPECT must return an object.");
 return {schema:"solo.worldforge.model-inspection/v1",projectId,modelId:report.modelId||projectId,command:"MODEL.INSPECT",checkedAt,report};
}

export function encodeUtf8Base64(value){
 if(typeof value!=="string")throw new TypeError("A string payload is required.");
 const bytes=new TextEncoder().encode(value);
 let binary="";
 for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));
 return btoa(binary);
}

export function createInspectionReportPath(projectId,stamp){
 if(typeof projectId!=="string"||!PROJECT_ID_PATTERN.test(projectId))throw new TypeError("A valid project ID is required.");
 if(typeof stamp!=="string"||!/^\d{8}T\d{9}Z$/.test(stamp))throw new TypeError("Timestamp must use YYYYMMDDTHHmmssSSSZ.");
 const slug=projectId.toLowerCase().replace(/[^a-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,70)||"model";
 return "logs/model-reports/"+slug+"-"+stamp+".json";
}

export function validateRemoteCommandEnvelope(envelope,{activeProjectId,capabilities,now=Date.now()}={}){
 if(!envelope||envelope.schema!=="solo.worldforge.remote-command/v1"||envelope.status!=="pending")return {valid:false,reason:"Неверная схема или статус команды."};
 if(typeof envelope.commandId!=="string"||!COMMAND_ID_PATTERN.test(envelope.commandId))return {valid:false,reason:"Неверный ID команды."};
 if(typeof activeProjectId!=="string"||envelope.targetProjectId!==activeProjectId)return {valid:false,reason:"Команда адресована другой модели. Открой нужный проект."};
 if(envelope.expiresAt){const expiry=Date.parse(envelope.expiresAt);if(!Number.isFinite(expiry)||now>expiry)return {valid:false,reason:"Срок команды истёк или дата повреждена."};}
 const inspect=command=>{
  if(!command||typeof command!=="object"||Array.isArray(command)||typeof command.op!=="string")return "Команда имеет неверный формат.";
  if(command.op==="BATCH.RUN"){
   if(!Array.isArray(command.commands)||!command.commands.length||command.commands.length>50)return "BATCH.RUN допускает от 1 до 50 команд.";
   for(const child of command.commands){const issue=inspect(child);if(issue)return issue;}
   return null;
  }
  const capability=capabilities?.[command.op];
  if(!capability||capability.status!=="implemented")return "Операция не зарегистрирована как реализованная: "+command.op;
  return null;
 };
 const reason=inspect(envelope.command);
 if(reason)return {valid:false,reason};
 if(JSON.stringify(envelope.command).length>20000)return {valid:false,reason:"Размер команды превышает лимит 20 КБ."};
 return {valid:true,reason:null};
}


export function createRemoteResultPath(commandId){
 if(typeof commandId!=="string"||!COMMAND_ID_PATTERN.test(commandId))throw new TypeError("A valid remote command ID is required.");
 return "logs/command-bridge/results/"+commandId+".json";
}

export function createRemoteResultEnvelope({commandId,targetProjectId,command,result=null,error=null,status="completed",startedAt,completedAt=new Date().toISOString()}={}){
 if(typeof commandId!=="string"||!COMMAND_ID_PATTERN.test(commandId))throw new TypeError("A valid remote command ID is required.");
 if(typeof targetProjectId!=="string"||!PROJECT_ID_PATTERN.test(targetProjectId))throw new TypeError("A valid target project ID is required.");
 if(!command||typeof command!=="object"||Array.isArray(command)||typeof command.op!=="string")throw new TypeError("A valid executed command is required.");
 if(!["completed","partial","failed"].includes(status))throw new TypeError("Invalid remote result status.");
 return {schema:"solo.worldforge.remote-result/v1",commandId,targetProjectId,startedAt:startedAt||completedAt,completedAt,status,command,result,error:error?String(error):null};
}
