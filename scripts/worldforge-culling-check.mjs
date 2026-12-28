// Winding check that does not depend on any orientation convention: a closed opaque model
// must look the same with back-face culling on and off. Inside-out faces make the two differ.
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";
import {compileWorldForgeObjectAuthoringPlan} from "../engine/v2/worldforge-object-authoring.mjs";

const root=process.cwd(),port=4177,artifact=path.resolve("artifacts/worldforge-culling-check");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css",".json":"application/json"};
let variant="current";
const server=createServer(async(req,res)=>{
 try{
  const file=path.resolve(root,"."+decodeURIComponent((req.url||"/").split("?")[0]));
  if(!file.startsWith(root+path.sep))throw new Error("blocked");
  let body=await readFile(file);
  // "before-a562840" serves the previous import condition, for a side-by-side comparison.
  if(variant==="before-a562840"&&file.endsWith("worldforge-quality-gate.mjs"))
   body=body.toString().replace("if(signedVolume> Math.max(","if(signedVolume< -Math.max(");
  res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
  res.end(body);
 }catch(error){res.writeHead(404);res.end(String(error.message));}
});
await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));

// Hand-written cube that follows the glTF rule (counter-clockwise = outside), independent of Babylon.
function referenceCubeGlb(){
 const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],
  [[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]];
 const pos=[],nor=[],idx=[];
 faces.forEach(([n,u,v],f)=>{
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(...n.map((x,i)=>(x+a*u[i]+b*v[i])*.2));nor.push(...n);}
  const o=f*4;idx.push(o,o+1,o+2,o,o+2,o+3);
 });
 const bin=Buffer.concat([Buffer.from(new Float32Array(pos).buffer),Buffer.from(new Float32Array(nor).buffer),Buffer.from(new Uint16Array(idx).buffer)]);
 const json={asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:"cube"}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}]}],
  materials:[{pbrMetallicRoughness:{baseColorFactor:[.6,.3,.15,1],metallicFactor:0,roughnessFactor:.8}}],
  buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:288},{buffer:0,byteOffset:288,byteLength:288},{buffer:0,byteOffset:576,byteLength:72}],
  accessors:[{bufferView:0,componentType:5126,count:24,type:"VEC3",min:[-.2,-.2,-.2],max:[.2,.2,.2]},
   {bufferView:1,componentType:5126,count:24,type:"VEC3"},{bufferView:2,componentType:5123,count:36,type:"SCALAR"}]};
 const pad=(b,fill)=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,fill)]);
 const j=pad(Buffer.from(JSON.stringify(json)),32),d=pad(bin,0);
 const u32=(...v)=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32LE(x,i*4));return b;};
 return Buffer.concat([u32(0x46546C67,2,28+j.length+d.length,j.length,0x4E4F534A),j,u32(d.length,0x004E4942),d]).toString("base64");
}

let browser;
const results=[],failures=[];
try{
 await mkdir(artifact,{recursive:true});
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server","--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]});
 const open=async()=>{
  const startupStartedAt=Date.now();
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  await page.goto("http://127.0.0.1:"+port+"/engine/v2/worldforge-reference.html?view=editor&wfui=1.0",{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.worldForgeCommandCenter?.execute&&!!window.__WORLDFORGE_REFERENCE__,null,{timeout:90000});
  page.__worldForgeStartupMs=Date.now()-startupStartedAt;
  return page;
 };
 const run=(page,command)=>page.evaluate(c=>window.worldForgeCommandCenter.execute(c),command);
 const setCulling=(page,on)=>page.evaluate(on=>{
  for(const mesh of window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false))
   for(const m of (mesh.material?.subMaterials||[mesh.material]))if(m)m.backFaceCulling=on;
 },on);
 const invert=page=>page.evaluate(()=>{
  for(const mesh of window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false)){
   const i=Array.from(mesh.getIndices());for(let k=0;k<i.length;k+=3)[i[k+1],i[k+2]]=[i[k+2],i[k+1]];
   mesh.setIndices(i);
  }
 });
 const describe=page=>page.evaluate(()=>window.__WORLDFORGE_REFERENCE__.activeModelRoot.getChildMeshes(false).filter(m=>m.getTotalVertices()).map(m=>{
  const p=m.getVerticesData("position"),i=m.getIndices();let v=0;
  for(let k=0;k<i.length;k+=3){const [a,b,c]=[i[k]*3,i[k+1]*3,i[k+2]*3];
   v+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);}
  return [Math.sign(v),m.sideOrientation,m.material?.sideOrientation,!!m.metadata?.worldForgeGeometryRepair?.windingFlipped,Math.sign(m.getWorldMatrix().determinant())];
 }).slice(0,2));
 async function measure(page,label,entry){
  entry.startupMs=page.__worldForgeStartupMs;
  entry.meshes_volume_meshSide_materialSide_flipped_det=await describe(page);
  entry.changedPixels=await compare(page,label);
  await invert(page);
  entry.changedPixelsWhenInvertedOnPurpose=await compare(page,label+"-inverted");
  results.push(entry);
 }
 async function compare(page,label){
  let worst=0;
  for(const [i,[alpha,beta]] of [[.9,.9],[-2.2,1.2],[2.4,2.5]].entries()){
   await run(page,{op:"VIEW.FRAME",target:"all"});
   const framed=await run(page,{op:"VIEW.FRAME",target:"all"});
   await run(page,{op:"VIEW.SET_CAMERA",alpha,beta,radius:framed.framingRadius*1.3,target:framed.center});
   const shots=[];
   for(const on of [true,false]){
    await setCulling(page,on);await page.waitForTimeout(700);
    shots.push(await page.locator("#view").screenshot());
   }
   await setCulling(page,true);
   await writeFile(path.join(artifact,label+"-"+i+".png"),shots[0]);
   const changed=await page.evaluate(async sources=>{
    const data=await Promise.all(sources.map(async s=>{
     const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+s)).blob());
     const c=new OffscreenCanvas(bitmap.width,bitmap.height),g=c.getContext("2d");g.drawImage(bitmap,0,0);
     return g.getImageData(0,0,c.width,c.height).data;
    }));
    let n=0;for(let p=0;p<data[0].length;p+=4)if(Math.abs(data[0][p]-data[1][p])+Math.abs(data[0][p+1]-data[1][p+1])+Math.abs(data[0][p+2]-data[1][p+2])>24)n++;
    return n;
   },shots.map(s=>s.toString("base64")));
   worst=Math.max(worst,changed);
  }
  return worst;
 }
 for(variant of ["current","before-a562840"]){
  const page=await open();
  await run(page,{op:"PROJECT.CREATE",modelId:"wf-culling-stool",name:"culling check"});
  const plan=compileWorldForgeObjectAuthoringPlan({planId:"wf-culling-stool",semanticInterpretation:{schema:"solo.worldforge.language/v1",objects:[{id:"furniture.stool",label:"stool",ambiguity:false}]}});
  for(const command of plan.commands.filter(c=>c.op==="GEOMETRY.CREATE_MESH"))await run(page,command);
  const saved=await run(page,{op:"PROJECT.SAVE"});
  await measure(page,variant+"-authored",{variant,case:"authored-stool"});
  await page.close();
  for(const [name,base64] of [["saved-stool-reimported",saved.glb.base64],["reference-cube",referenceCubeGlb()]]){
   const p=await open();
   await run(p,{op:"PROJECT.IMPORT_GLB",base64,name});
   await measure(p,variant+"-"+name,{variant,case:name});
   await p.close();
  }
 }
}catch(error){failures.push(String(error?.stack||error).slice(0,900));}
finally{await browser?.close();server.close();}
for(const r of results){
 console.log("::notice title=culling-check::"+JSON.stringify(r));
 if(r.changedPixelsWhenInvertedOnPurpose<50)failures.push("Deliberate inversion control was not detected: "+r.case+" ("+r.changedPixelsWhenInvertedOnPurpose+" pixels)");
 if(r.variant==="current"&&r.changedPixels>Math.max(50,r.changedPixelsWhenInvertedOnPurpose*0.02))failures.push("Inside-out faces: "+r.case+" ("+r.changedPixels+" pixels)");
}
for(const f of failures)console.log("::error::"+f.replace(/\n/g," "));
if(failures.length)process.exit(1);
