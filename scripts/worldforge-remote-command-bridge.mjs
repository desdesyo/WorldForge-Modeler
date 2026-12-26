import {readFile,writeFile,mkdir,readdir,access} from "node:fs/promises";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {WORLDFORGE_COMMAND_CAPABILITIES} from "../engine/v2/worldforge-command-database.mjs";
import {validateRemoteCommandForRunner,createRemoteCommandCompletion} from "../engine/v2/worldforge-remote-command-queue.mjs";

const root=process.cwd();
const inbox=path.join(root,"logs/command-bridge/inbox");
const legacyInbox=path.join(root,"logs/command-bridge/inbox.json");
const results=path.join(root,"logs/command-bridge/results");
const claims=path.join(root,"logs/command-bridge/claims");
const artifacts=path.join(root,"artifacts");
const commandFile=path.join(artifacts,"worldforge-remote-command.json");
const envelopeFile=path.join(artifacts,"worldforge-remote-envelope.json");
const summaryFile=path.join(artifacts,"worldforge-command/runner-summary.json");
const repository=process.env.GITHUB_REPOSITORY||"desdesyo/WorldForge-Modeler";
const token=process.env.GITHUB_TOKEN||"";
const now=()=>new Date().toISOString();
const exists=async file=>access(file).then(()=>true,()=>false);
const readJson=async file=>JSON.parse(await readFile(file,"utf8"));
async function requireAppend(file,key,value){const {appendFile}=await import("node:fs/promises");await appendFile(file,key+"="+String(value)+"\n");}
function gitCommit(paths,message){
 execFileSync("git",["config","user.name","github-actions[bot]"]);
 execFileSync("git",["config","user.email","41898282+github-actions[bot]@users.noreply.github.com"]);
 execFileSync("git",["add",...paths]);
 execFileSync("git",["commit","-m",message]);
 execFileSync("git",["push","origin","HEAD:main"]);
}
async function loadProjectIds(){
 const index=await readJson(path.join(root,"engine/v2/generated/worldforge-projects/index.json"));
 return (index.projects||[]).map(item=>item.id).filter(Boolean);
}
async function prepare(){
 await mkdir(inbox,{recursive:true});await mkdir(results,{recursive:true});await mkdir(claims,{recursive:true});await mkdir(artifacts,{recursive:true});
 const projectIds=await loadProjectIds();
 const names=(await readdir(inbox)).filter(name=>name.endsWith(".json")).sort();
 const files=[...(await exists(legacyInbox)?[legacyInbox]:[]),...names.map(name=>path.join(inbox,name))];
 for(const file of files){
  const name=path.basename(file);
  let envelope;
  try{envelope=await readJson(file);}catch(error){console.error("Skipping unreadable inbox item",name,error.message);continue;}
  const safeCommandId=typeof envelope?.commandId==="string"&&/^[A-Za-z0-9_-]{8,80}$/.test(envelope.commandId);
  if(!safeCommandId){console.error("Skipping inbox item with invalid command ID:",name);continue;}
  const resultPath=path.join(results,envelope.commandId+".json");
  const claimPath=path.join(claims,envelope.commandId+".json");
  if(await exists(resultPath)||await exists(claimPath))continue;
  const check=validateRemoteCommandForRunner(envelope,{capabilities:WORLDFORGE_COMMAND_CAPABILITIES,projectIds});
  if(!check.valid){
   const failed={schema:"solo.worldforge.remote-result/v1",commandId:String(envelope.commandId||name.replace(/\.json$/,"")),targetProjectId:String(envelope.targetProjectId||"invalid"),startedAt:now(),completedAt:now(),status:"failed",command:envelope.command||{op:"INVALID"},result:null,error:check.reason};
   const safeId=/^[A-Za-z0-9_-]{8,80}$/.test(failed.commandId)&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(failed.targetProjectId);
   if(safeId){const dest=path.join(results,failed.commandId+".json");await writeFile(dest,JSON.stringify(failed,null,2)+"\n");gitCommit([dest],`Reject WorldForge remote command ${failed.commandId}`);}
   continue;
  }
  const claim={schema:"solo.worldforge.remote-claim/v1",commandId:envelope.commandId,targetProjectId:envelope.targetProjectId,status:"executing",claimedAt:now()};
  await writeFile(claimPath,JSON.stringify(claim,null,2)+"\n");
  gitCommit([claimPath],`Claim WorldForge remote command ${envelope.commandId}`);
  await writeFile(commandFile,JSON.stringify(envelope.command,null,2)+"\n");
  await writeFile(envelopeFile,JSON.stringify(envelope,null,2)+"\n");
  await requireAppend(process.env.GITHUB_OUTPUT,"has_command","true");
  await requireAppend(process.env.GITHUB_OUTPUT,"command_id",envelope.commandId);
  await requireAppend(process.env.GITHUB_OUTPUT,"project_id",check.projectId);
  console.log("Prepared remote WorldForge command",envelope.commandId,envelope.targetProjectId,envelope.command.op);
  return;
 }
 await requireAppend(process.env.GITHUB_OUTPUT,"has_command","false");
 console.log("No pending WorldForge remote commands.");
}
async function hasPending(){
 const names=(await readdir(inbox)).filter(name=>name.endsWith(".json"));
 const files=[...(await exists(legacyInbox)?[legacyInbox]:[]),...names.map(name=>path.join(inbox,name))];
 for(const file of files){
  let envelope;try{envelope=await readJson(file);}catch{continue;}
  const id=envelope?.commandId;
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(id))continue;
  if(!(await exists(path.join(results,id+".json")))&&!(await exists(path.join(claims,id+".json"))))return true;
 }
 return false;
}
async function dispatchNext(){
 if(!token)return;
 const response=await fetch(`https://api.github.com/repos/${repository}/actions/workflows/worldforge-remote-command-bridge.yml/dispatches`,{method:"POST",headers:{Authorization:`Bearer ${token}`,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},body:JSON.stringify({ref:"main"})});
 if(!response.ok)throw new Error("Could not queue next remote command: HTTP "+response.status+" "+await response.text());
}
async function complete(){
 const envelope=await readJson(envelopeFile);
 const summary=await exists(summaryFile)?await readJson(summaryFile):null;
 const error=process.env.WORLDFORGE_RUNNER_OUTCOME==="failure"?"WorldForge runner failed before verified completion.":null;
 const completion=createRemoteCommandCompletion({envelope,runnerSummary:summary,error,startedAt:envelope.createdAt||now(),completedAt:now()});
 await mkdir(results,{recursive:true});
 const destination=path.join(results,envelope.commandId+".json");
 const claimPath=path.join(claims,envelope.commandId+".json");
 if(await exists(destination))throw new Error("A result already exists for command "+envelope.commandId);
 const claim=await readJson(claimPath);
 claim.status=completion.status;claim.completedAt=completion.completedAt;claim.resultPath=path.relative(root,destination);
 await writeFile(claimPath,JSON.stringify(claim,null,2)+"\n");
 await writeFile(destination,JSON.stringify(completion,null,2)+"\n");
 gitCommit([destination,claimPath],`Complete WorldForge remote command ${envelope.commandId}: ${completion.status}`);
 console.log(JSON.stringify({commandId:completion.commandId,status:completion.status,resultPath:path.relative(root,destination)}));
 if(await hasPending())await dispatchNext();
 else console.log("Remote command queue is empty; no idle workflow was scheduled.");
}
const mode=process.argv[2];
if(mode==="prepare")await prepare();
else if(mode==="complete")await complete();
else throw new Error("Usage: node scripts/worldforge-remote-command-bridge.mjs prepare|complete");
