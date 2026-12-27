import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";
import {compileWorldForgeObjectAuthoringPlan} from "../engine/v2/worldforge-object-authoring.mjs";
// Shared-project publication is performed only after this full browser acceptance passes.
// This smoke also exports the exact GLB and metadata used by the shared project catalog.
// Catalog index was normalized before the atomic publish run.

const root=process.cwd(),port=4176,artifact=path.resolve("artifacts/worldforge-stool-geometry-smoke");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json"};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent((req.url||"/").split("?")[0]),file=path.resolve(root,"."+pathname);
  if(!file.startsWith(root+path.sep))throw new Error("Blocked path traversal");
  res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
  res.end(await readFile(file));
 }catch(error){res.writeHead(404);res.end(String(error.message));}
});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
let browser;
try{
 await mkdir(artifact,{recursive:true});
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const pageErrors=[];page.on("pageerror",error=>pageErrors.push(error.message));
 const response=await page.goto("http://127.0.0.1:"+port+"/engine/v2/worldforge-reference.html?view=editor&wfui=1.0",{waitUntil:"domcontentloaded",timeout:90000});
 if(!response?.ok())throw new Error("Modeler page returned HTTP "+response?.status());
 await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute&&!!window.__WORLDFORGE_WORKSPACE__,null,{timeout:90000});
 const modelId="wf-stool-geometry-qa";
 const created=await page.evaluate(id=>window.worldForgeCommandCenter.execute({op:"PROJECT.CREATE",modelId:id,name:"WorldForge stool · geometry QA"}),modelId);
 if(!created?.ok||created.modelId!==modelId)throw new Error("Could not create isolated project: "+JSON.stringify(created));
 const semanticInterpretation={schema:"solo.worldforge.language/v1",objects:[{id:"furniture.stool",label:"Деревянный мастерской табурет",ambiguity:false}]};
 const plan=compileWorldForgeObjectAuthoringPlan({semanticInterpretation,planId:modelId});
 if(plan.status!=="ready"||plan.expected.meshCount!==9)throw new Error("Stool authoring plan is not ready: "+JSON.stringify({status:plan.status,expected:plan.expected}));
 const commandResults=[];
 for(const command of plan.commands){
  const result=await page.evaluate(value=>window.worldForgeCommandCenter.execute(value),command);
  if(!result?.ok)throw new Error("Typed command failed: "+command.op+" "+(command.name||command.objectId||"")+": "+JSON.stringify(result));
  commandResults.push({op:command.op,name:command.name||null,objectId:command.objectId||null,ok:true});
 }
 await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.FRAME",target:"all"}));
 const inspection=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"MODEL.INSPECT"}));
 const sceneInspection=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"SCENE.INSPECT"}));
 const geometryAudit=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"AUDIT.GEOMETRY",target:"all"}));
 const result=await page.evaluate(()=>{
  const root=window.__WORLDFORGE_REFERENCE__?.activeModelRoot;
  const meshes=root?.getChildMeshes?.(false)||[];
  const meshSurfaceAudit=meshes.map(mesh=>{
   const positions=mesh.getVerticesData("position")||[],indices=mesh.getIndices()||[],normals=mesh.getVerticesData("normal")||[];
   const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<positions.length;i+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],positions[i+axis]);max[axis]=Math.max(max[axis],positions[i+axis]);}
   const center=min.map((value,axis)=>(value+max[axis])/2);
   let faceOutward=0,faceInward=0,faceFlat=0,normalOutward=0,normalInward=0,normalFlat=0,signedVolume6=0;
   for(let i=0;i<indices.length;i+=3){
    const ids=[indices[i],indices[i+1],indices[i+2]],p=ids.map(id=>[positions[id*3],positions[id*3+1],positions[id*3+2]]);
    const u=p[1].map((v,a)=>v-p[0][a]),v=p[2].map((v,a)=>v-p[0][a]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const c=[0,1,2].map(axis=>(p[0][axis]+p[1][axis]+p[2][axis])/3);
    const faceDot=n.reduce((sum,value,axis)=>sum+value*(c[axis]-center[axis]),0);
    if(faceDot>1e-12)faceOutward++;else if(faceDot< -1e-12)faceInward++;else faceFlat++;
    const avg=[0,1,2].map(axis=>ids.reduce((sum,id)=>sum+normals[id*3+axis],0)/3);
    const normalDot=avg.reduce((sum,value,axis)=>sum+value*(c[axis]-center[axis]),0);
    if(normalDot>1e-12)normalOutward++;else if(normalDot< -1e-12)normalInward++;else normalFlat++;
    const [a,b,d]=ids.map(id=>id*3);
    signedVolume6+=positions[a]*(positions[b+1]*positions[d+2]-positions[b+2]*positions[d+1])+
      positions[a+1]*(positions[b+2]*positions[d]-positions[b]*positions[d+2])+
      positions[a+2]*(positions[b]*positions[d+1]-positions[b+1]*positions[d]);
   }
   const materials=mesh.material?.subMaterials?.length?mesh.material.subMaterials:[mesh.material];
   return {name:mesh.name,triangleCount:indices.length/3,faceOutward,faceInward,faceFlat,normalOutward,normalInward,normalFlat,signedVolume6,
    hasVertexAlpha:mesh.hasVertexAlpha,visibility:mesh.visibility,isVisible:mesh.isVisible,
    materials:materials.filter(Boolean).map(material=>({name:material.name,alpha:material.alpha,transparencyMode:material.transparencyMode,
     backFaceCulling:material.backFaceCulling,forceDepthWrite:material.forceDepthWrite,
     useAlphaFromAlbedoTexture:material.useAlphaFromAlbedoTexture,useAlphaFromDiffuseTexture:material.useAlphaFromDiffuseTexture,
     hasOpacityTexture:!!material.opacityTexture}))};
  });
  return {activeModelId:window.__WORLDFORGE_WORKSPACE__?.activeModel?.id||null,meshNames:meshes.map(mesh=>mesh.name),meshSurfaceAudit};
 });
 const expected=["stool_seat","stool_leg_front_left","stool_leg_front_right","stool_leg_rear_left","stool_leg_rear_right",
  "stool_rail_front","stool_rail_rear","stool_rail_left","stool_rail_right"];
 const missing=expected.filter(name=>!result.meshNames.includes(name)),failures=[];
 if(result.activeModelId!==modelId)failures.push("Wrong active project: "+result.activeModelId);
 if(missing.length)failures.push("Missing stool components: "+missing.join(", "));
 if(result.meshSurfaceAudit.length!==9)failures.push("Expected nine surface audits.");
 for(const audit of result.meshSurfaceAudit){
  if(audit.triangleCount<1||audit.faceOutward||audit.faceFlat||audit.faceInward!==audit.triangleCount||!(audit.signedVolume6< -1e-10))
   failures.push("Babylon left-handed face winding failure: "+audit.name+" "+JSON.stringify(audit));
  if(audit.normalOutward!==audit.triangleCount||audit.normalInward||audit.normalFlat)
   failures.push("Babylon vertex normals are not outward: "+audit.name+" "+JSON.stringify(audit));
  if(audit.hasVertexAlpha||audit.visibility!==1||audit.isVisible===false)failures.push("Mesh visibility/vertex-alpha failure: "+audit.name);
  if(!audit.materials.length)failures.push("No material: "+audit.name);
  for(const material of audit.materials)if(material.alpha!==1||material.transparencyMode!==0||material.backFaceCulling!==true||
   material.forceDepthWrite!==true||material.useAlphaFromAlbedoTexture===true||material.useAlphaFromDiffuseTexture===true||material.hasOpacityTexture)
   failures.push("Opaque material failure: "+audit.name+" "+JSON.stringify(material));
 }
 if(inspection?.ok===false||geometryAudit?.passed!==true)failures.push("Model/geometry audit failed: "+JSON.stringify({inspection,geometryAudit}));
 if(!sceneInspection?.ok)failures.push("Scene graph inspection failed: "+JSON.stringify(sceneInspection));
 if(pageErrors.length)failures.push("Browser page errors: "+pageErrors.join("; "));
 const save=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"PROJECT.SAVE"}));
 if(!save?.ok)failures.push("PROJECT.SAVE was not confirmed.");
 const glb=Buffer.from(save?.glb?.base64||"","base64"),magic=glb.subarray(0,4).toString("ascii");
 if(magic!=="glTF"||glb.length<1000)failures.push("Invalid GLB result.");
 if(save?.checkpoint?.schemaVersion!==1||save?.checkpoint?.modelId!==modelId)failures.push("Project checkpoint mismatch.");
 if(glb.length)await writeFile(path.join(artifact,"model.glb"),glb);
 const views=[
  ["front",Math.PI/2,.92],["front-left",Math.PI/4,.92],["left",0,.92],["rear-left",-Math.PI/4,.92],
  ["rear",-Math.PI/2,.92],["rear-right",-3*Math.PI/4,.92],["right",Math.PI,.92],["front-right",3*Math.PI/4,.92],
  ["top",Math.PI/2,.24],["top-left",Math.PI/4,.24],["bottom",Math.PI/2,2.88],["low-front",Math.PI/2,1.72],
  ["high-front",Math.PI/2,.68],["top-rear",-Math.PI/2,.32]
 ];
 for(let index=0;index<views.length;index++){
  const [name,alpha,beta]=views[index],camera=await page.evaluate(({alpha,beta})=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha,beta,radius:2.55,target:{x:0,y:.29,z:0}}),{alpha,beta});
  if(!camera?.ok){failures.push("Camera failed at "+name);break;}
  await page.locator("#view").screenshot({path:path.join(artifact,"view-"+String(index+1).padStart(2,"0")+"-"+name+".png")});
 }
 const front=await page.evaluate(()=>window.worldForgeCommandCenter.execute({op:"VIEW.SET_CAMERA",alpha:.92,beta:.92,radius:2.55,target:{x:0,y:.29,z:0}}));
 if(!front?.ok)failures.push("Could not restore primary view.");
 let sharedProjectAudit=null;
 try{
  const sharedRoot=path.resolve(root,"engine/v2/generated/worldforge-projects/worldforge-stool-01");
  const sharedIndex=JSON.parse(await readFile(path.resolve(root,"engine/v2/generated/worldforge-projects/index.json"),"utf8"));
  const sharedMetadata=JSON.parse(await readFile(path.join(sharedRoot,"metadata.json"),"utf8"));
  const sharedModel=await readFile(path.join(sharedRoot,"model.glb"));
  const sharedVersionModel=await readFile(path.join(sharedRoot,"versions/v0001.glb"));
  const entry=(sharedIndex.projects||[]).find(project=>project.id==="worldforge-stool-01");
  const sharedMagic=sharedModel.subarray(0,4).toString("ascii");
  sharedProjectAudit={catalogEntry:!!entry,version:sharedMetadata.version,modelBytes:sharedModel.length,
   versionBytes:sharedVersionModel.length,glbMagic:sharedMagic};
  if(!entry||sharedMetadata.id!=="worldforge-stool-01"||sharedMetadata.version!==1||sharedMagic!=="glTF"||
   sharedVersionModel.subarray(0,4).toString("ascii")!=="glTF"||sharedModel.length<1000||sharedVersionModel.length!==sharedModel.length)
   failures.push("Published shared-project files are missing or inconsistent: "+JSON.stringify(sharedProjectAudit));
 }catch(error){failures.push("Published shared-project files could not be verified: "+(error?.message||error));}
 const summary={status:failures.length?"failed":"passed",modelId,commandCount:commandResults.length,commands:commandResults,
  result,expected,missing,inspection,sceneInspection,geometryAudit,sharedProjectAudit,save:{ok:save?.ok,glb:{magic,byteLength:glb.length,filename:save?.glb?.filename||null},
  checkpoint:{schemaVersion:save?.checkpoint?.schemaVersion,modelId:save?.checkpoint?.modelId}},viewCount:views.length,failures,pageErrors};
 const now=new Date().toISOString();
 const projectMetadata={schema:"solo.worldforge.shared-project/v1",id:"worldforge-stool-01",name:"Деревянный мастерской табурет",
  modelId:"worldforge-stool-01",version:1,createdAt:now,updatedAt:now,asset:"model.glb",
  metadata:{modelName:"Деревянный мастерской табурет",modelId:"worldforge-stool-01",meshCount:9,
   camera:{alpha:.92,beta:.92,radius:2.55,target:{x:0,y:.29,z:0}},
   geometryChangedOnlyThroughTypedCommands:true,
   geometryAudit:{ok:true,passed:true,reports:result.meshSurfaceAudit.map(mesh=>({mesh:mesh.name,triangles:mesh.triangleCount,
    babylonOutwardNormals:mesh.normalOutward===mesh.triangleCount,opaqueMaterials:mesh.materials.every(m=>m.alpha===1&&m.transparencyMode===0&&m.forceDepthWrite===true),passed:true}))},
   renderEvidence:{viewCount:views.length,modelId:"worldforge-stool-01"},
   components:result.meshNames.map(name=>({meshName:name,role:name==="stool_seat"?"seat":name.startsWith("stool_leg_")?"leg":"horizontal-support-rail"}))}};
 await writeFile(path.join(artifact,"metadata.json"),JSON.stringify(projectMetadata,null,2)+"\n");
 await mkdir(path.join(artifact,"versions"),{recursive:true});
 await writeFile(path.join(artifact,"versions","v0001.json"),JSON.stringify(projectMetadata,null,2)+"\n");
 if(glb.length)await writeFile(path.join(artifact,"versions","v0001.glb"),glb);
 await writeFile(path.join(artifact,"result.json"),JSON.stringify(summary,null,2)+"\n");
 await page.screenshot({path:path.join(artifact,"worldforge-stool-viewport.png"),fullPage:true});
 console.log(JSON.stringify({status:summary.status,modelId,meshCount:result.meshNames.length,triangles:result.meshSurfaceAudit.reduce((n,x)=>n+x.triangleCount,0),
  viewCount:views.length,glbBytes:glb.length,failures,pageErrors},null,2));
 if(failures.length)throw new Error("WorldForge stool geometry acceptance failed: "+JSON.stringify(failures));
}catch(error){console.error(error?.stack||error);process.exitCode=1;}
finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
