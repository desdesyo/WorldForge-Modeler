// Mandatory AK-74 rotation/opacity regression gate.
// Loads the exact generated shared GLB through the real phone Viewer, rotates through 24
// camera poses, audits every renderable mesh/material, and compares baseline pixels against
// a diagnostic pass with all unintended alpha/transparency paths forcibly disabled.
// A clean metadata audit alone is never reported as proof of visual acceptance.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const out = path.resolve(process.env.OUT || 'docs/evidence/ak74/rotation-opacity');
const id = 'ak74-classic-01';
const port = 4182;
const mime = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript', '.js':'text/javascript', '.json':'application/json', '.css':'text/css' };
const server = createServer(async (req,res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent((req.url || '/').split('?')[0]));
    if (!file.startsWith(root + path.sep)) throw new Error('blocked path');
    res.writeHead(200, {'content-type':mime[path.extname(file)] || 'application/octet-stream','cache-control':'no-store'});
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
const browser = await chromium.launch({ args:['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server','--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const report = { schema:'worldforge.rotation-opacity-gate/v1', modelId:id, status:'running', views:[], failures:[], limitations:[] };
try {
  await mkdir(out,{recursive:true});
  const page = await browser.newPage({viewport:{width:900,height:900},deviceScaleFactor:1});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**', async route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname.split('/main/')[1]);
    try { await route.fulfill({body:await readFile(path.join(root,rel)),headers:{'access-control-allow-origin':'*'}}); }
    catch { await route.fulfill({status:404}); }
  });
  const url = 'http://127.0.0.1:'+port+'/engine/v2/worldforge-reference.html?view=picker&wfui=1.0&project='+id;
  const response = await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  if (!response?.ok()) throw new Error('Viewer HTTP '+response?.status());
  await page.waitForFunction(() => window.__WORLDFORGE_WORKSPACE__?.activeModel?.id === 'shared:ak74-classic-01' &&
    window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount >= 84,null,{timeout:120000});
  await page.waitForTimeout(2500);
  const setup = await page.evaluate(async () => {
    const R=window.__WORLDFORGE_REFERENCE__, scene=R?.scene, engine=scene?.getEngine(), model=R?.activeModelRoot, camera=R?.camera;
    if(!scene||!engine||!model||!camera) throw new Error('Viewer scene/model/camera unavailable');
    const meshes=model.getChildMeshes(false).filter(m=>m&&!m.isDisposed?.()&&m.getTotalVertices()>0&&m.isEnabled()&&m.isVisible);
    const materials=[...new Set(meshes.flatMap(m=>m.material?(m.material.subMaterials||[m.material]):[]).filter(Boolean))];
    if(meshes.length<84) throw new Error('Expected >=84 AK-74 meshes; got '+meshes.length);
    const { inspectTriangleGeometry } = await import('./worldforge-quality-gate.mjs');
    const topologyOf=m=>inspectTriangleGeometry(m.getVerticesData('position')||[],m.getIndices()||[],{
      expectedClosed:false,expectedConnected:false,detectSelfIntersections:true,maxSelfIntersectionPairs:250000
    });
    const meshAudit=meshes.map(m=>{
      const colors=m.getVerticesData('color'), colorBuffer=m.getVertexBuffer('color');
      const colorStride=colorBuffer?.getSize?.()||0, vertexAlpha=colorStride===4&&!!m.hasVertexAlpha;
      let alphaMin=1,alphaMax=1,alphaSamples=0;
      if(colorStride===4&&colors?.length>=4) for(let i=3;i<colors.length;i+=4){alphaMin=Math.min(alphaMin,colors[i]);alphaMax=Math.max(alphaMax,colors[i]);alphaSamples++;}
      return {name:m.name,vertices:m.getTotalVertices(),triangles:Math.floor(m.getTotalIndices()/3),
        visibility:m.visibility,isVisible:m.isVisible,hasVertexAlpha:vertexAlpha,colorStride,
        vertexAlphaMin:alphaSamples?alphaMin:null,vertexAlphaMax:alphaSamples?alphaMax:null,
        vertexAlphaSamples:alphaSamples,topology:topologyOf(m)};
    });
    const materialAudit=materials.map(m=>({name:m.name,alpha:m.alpha,transparencyMode:m.transparencyMode,
      needAlphaBlending:!!m.needAlphaBlending?.(),needAlphaTesting:!!m.needAlphaTesting?.(),
      backFaceCulling:m.backFaceCulling,forceDepthWrite:m.forceDepthWrite,disableDepthWrite:m.disableDepthWrite,
      useAlphaFromAlbedoTexture:m.useAlphaFromAlbedoTexture,useAlphaFromDiffuseTexture:m.useAlphaFromDiffuseTexture,
      opacityTexture:!!m.opacityTexture,albedoTexture:!!m.albedoTexture,diffuseTexture:!!m.diffuseTexture}));
    const bounds=model.getHierarchyBoundingVectors(true), size=bounds.max.subtract(bounds.min).length();
    if(!(size>0)) throw new Error('AK-74 has empty bounds');
    camera.lowerRadiusLimit=null;camera.upperRadiusLimit=null;camera.setTarget(bounds.min.add(bounds.max).scale(.5));
    camera.radius=size*1.35;camera.minZ=Math.max(size/1000,.001);camera.maxZ=size*100;
    engine.stopRenderLoop();
    return {meshCount:meshes.length,materialCount:materials.length,meshAudit,materialAudit,
      center:bounds.min.add(bounds.max).scale(.5).asArray(),radius:size*1.35};
  });
  report.setup=setup;
  await page.evaluate(()=>{
    const R=window.__WORLDFORGE_REFERENCE__,model=R.activeModelRoot;
    const meshes=model.getChildMeshes(false).filter(m=>m&&m.getTotalVertices()>0&&m.isEnabled()&&m.isVisible);
    const materials=[...new Set(meshes.flatMap(m=>m.material?(m.material.subMaterials||[m.material]):[]).filter(Boolean))];
    window.__AK74_ROTATION_GATE_FLAGS__={meshes:meshes.map(m=>({mesh:m,visibility:m.visibility,isVisible:m.isVisible,hasVertexAlpha:m.hasVertexAlpha})),materials:materials.map(m=>({material:m,alpha:m.alpha,transparencyMode:m.transparencyMode,backFaceCulling:m.backFaceCulling,forceDepthWrite:m.forceDepthWrite,disableDepthWrite:m.disableDepthWrite,needDepthPrePass:m.needDepthPrePass,twoSidedLighting:m.twoSidedLighting,useAlphaFromAlbedoTexture:m.useAlphaFromAlbedoTexture,useAlphaFromDiffuseTexture:m.useAlphaFromDiffuseTexture,opacityTexture:m.opacityTexture}))};
  });
  const capture=async (name,alpha,beta)=>{
    await page.evaluate(({alpha,beta})=>{
      const R=window.__WORLDFORGE_REFERENCE__,c=R.camera;
      c.alpha=alpha;c.beta=beta;R.scene.render();R.scene.render();
    },{alpha,beta});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const pathName=path.join(out,name+'.png');
    const shot=await page.locator('#view').screenshot({path:pathName});
    const pixels=await page.evaluate(base64=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>{
        const copy=document.createElement('canvas');copy.width=img.width;copy.height=img.height;
        const ctx=copy.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
        const data=ctx.getImageData(0,0,copy.width,copy.height).data;
        const hist=new Map();
        for(let y=100;y<copy.height-100;y+=2)for(let x=100;x<copy.width-100;x+=2){const i=(y*copy.width+x)*4,k=data[i]+','+data[i+1]+','+data[i+2];hist.set(k,(hist.get(k)||0)+1);}
        const background=[...(hist.entries())].sort((a,b)=>b[1]-a[1])[0]?.[0].split(',').map(Number)||[185,120,75];
        let silhouettePixels=0,opaquePixels=0,centralPixels=0;
        const x0=Math.floor(copy.width*.17),x1=Math.ceil(copy.width*.83),y0=Math.floor(copy.height*.17),y1=Math.ceil(copy.height*.83);
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*copy.width+x)*4;if(data[i+3]===255)opaquePixels++;centralPixels++;
          const d=Math.abs(data[i]-background[0])+Math.abs(data[i+1]-background[1])+Math.abs(data[i+2]-background[2]);
          if(data[i+3]===255&&d>36)silhouettePixels++;}
        resolve({width:copy.width,height:copy.height,backgroundRgb:background,opaquePixels,centralPixels,silhouettePixels,
          silhouetteFraction:silhouettePixels/Math.max(1,centralPixels)});
      };img.onerror=reject;img.src='data:image/png;base64,'+base64;
    }),shot.toString('base64'));
    return {path:pathName,pixels,base64:shot.toString('base64')};
  };
  const views=[];
  for(const beta of [.52,1.05,1.57,2.25]) for(let k=0;k<6;k++) views.push({alpha:k*Math.PI/3+.13,beta});
  for(let i=0;i<views.length;i++){
    const v=views[i],name='view-'+String(i+1).padStart(2,'0');
    await page.evaluate(()=>{const f=window.__AK74_ROTATION_GATE_FLAGS__;for(const x of f.meshes){x.mesh.visibility=x.visibility;x.mesh.isVisible=x.isVisible;x.mesh.hasVertexAlpha=x.hasVertexAlpha;}for(const x of f.materials){const m=x.material;m.alpha=x.alpha;m.transparencyMode=x.transparencyMode;m.backFaceCulling=x.backFaceCulling;m.forceDepthWrite=x.forceDepthWrite;m.disableDepthWrite=x.disableDepthWrite;m.needDepthPrePass=x.needDepthPrePass;m.twoSidedLighting=x.twoSidedLighting;m.useAlphaFromAlbedoTexture=x.useAlphaFromAlbedoTexture;m.useAlphaFromDiffuseTexture=x.useAlphaFromDiffuseTexture;m.opacityTexture=x.opacityTexture;}});
    const normal=await capture(name+'-baseline',v.alpha,v.beta);
    await page.evaluate(()=>{
      const flags=window.__AK74_ROTATION_GATE_FLAGS__;
      for(const x of flags.meshes){const m=x.mesh;m.visibility=1;m.isVisible=true;m.hasVertexAlpha=false;}
      for(const x of flags.materials){const m=x.material;
        m.alpha=1;m.transparencyMode=0;m.backFaceCulling=true;m.forceDepthWrite=true;
        m.disableDepthWrite=false;m.needDepthPrePass=false;m.twoSidedLighting=false;
        m.useAlphaFromAlbedoTexture=false;m.useAlphaFromDiffuseTexture=false;m.opacityTexture=null;
        for(const color of [m.albedoColor,m.diffuseColor,m.baseColor]) if(color&&'a' in color) color.a=1;
      }
    });
    const normalized=await capture(name+'-opaque-control',v.alpha,v.beta);
    let delta=await page.evaluate(async ({a,b})=>{
      const load=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src='data:image/png;base64,'+src;});
      const [ia,ib]=await Promise.all([load(a),load(b)]),c=document.createElement('canvas');c.width=ia.width;c.height=ia.height;
      const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(ia,0,0);const da=x.getImageData(0,0,c.width,c.height).data;
      x.clearRect(0,0,c.width,c.height);x.drawImage(ib,0,0);const db=x.getImageData(0,0,c.width,c.height).data;
      let changed=0,area=0,total=0;
      for(let i=0;i<da.length;i+=4){if(da[i+3]>8||db[i+3]>8)area++;if(Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2])>24)changed++;total++;}
      return {changedPixels:changed,comparedPixels:total,changedFraction:changed/Math.max(1,area),areaPixels:area};
    },{a:normal.base64,b:normalized.base64});
    report.views.push({index:i+1,alpha:v.alpha,beta:v.beta,baseline:normal.pixels,opaqueControl:normalized.pixels,delta});
    if(i===0){
      const injected=await page.evaluate(()=>{
        const flags=window.__AK74_ROTATION_GATE_FLAGS__,materials=flags.materials.map(x=>x.material);
        if(!materials.length) throw new Error('No material available for positive control');
        window.__AK74_ROTATION_GATE_INJECTED__=materials.map(m=>({m,alpha:m.alpha,transparencyMode:m.transparencyMode,forceDepthWrite:m.forceDepthWrite}));
        for(const m of materials){m.alpha=.28;m.transparencyMode=2;m.forceDepthWrite=false;}return materials.length+' materials';
      });
      const fault=await capture('positive-control-transparent-injected',v.alpha,v.beta);
      const faultDelta=await page.evaluate(async ({a,b})=>{
        const load=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src='data:image/png;base64,'+src;});
        const [ia,ib]=await Promise.all([load(a),load(b)]),c=document.createElement('canvas');c.width=ia.width;c.height=ia.height;
        const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(ia,0,0);const da=x.getImageData(0,0,c.width,c.height).data;
        x.clearRect(0,0,c.width,c.height);x.drawImage(ib,0,0);const db=x.getImageData(0,0,c.width,c.height).data;
        let changed=0,area=0;for(let j=0;j<da.length;j+=4){if(da[j+3]>8||db[j+3]>8)area++;if(Math.abs(da[j]-db[j])+Math.abs(da[j+1]-db[j+1])+Math.abs(da[j+2]-db[j+2])>24)changed++;}
        return {changedPixels:changed,areaPixels:area,changedFraction:changed/Math.max(1,area)};
      },{a:normalized.base64,b:fault.base64});
      report.positiveControl={material:injected,delta:faultDelta};
      if(faultDelta.changedFraction<.002) report.failures.push('Positive control failed: injected transparent material did not produce detectable pixel changes.');
      await page.evaluate(()=>{for(const x of window.__AK74_ROTATION_GATE_INJECTED__){x.m.alpha=x.alpha;x.m.transparencyMode=x.transparencyMode;x.m.forceDepthWrite=x.forceDepthWrite;}delete window.__AK74_ROTATION_GATE_INJECTED__;});
    }
    if(normal.pixels.silhouettePixels<500||normal.pixels.silhouetteFraction>.65)
      report.failures.push('View '+(i+1)+' has invalid foreground silhouette coverage: '+JSON.stringify(normal.pixels));
    if(delta.changedFraction>.002) report.failures.push('Opaque normalization materially changed rendered pixels at view '+(i+1)+': '+delta.changedFraction);
  }
  const stateFailures=[];
  for(const m of setup.meshAudit){
    if(m.visibility<.999||m.isVisible===false|| (m.vertexAlphaMin!==null&&(m.vertexAlphaMin<.999||m.vertexAlphaMax<.999)))
      stateFailures.push({type:'mesh alpha/visibility',name:m.name,visibility:m.visibility,isVisible:m.isVisible,colorStride:m.colorStride,hasVertexAlpha:m.hasVertexAlpha,vertexAlphaMin:m.vertexAlphaMin,vertexAlphaMax:m.vertexAlphaMax,vertexAlphaSamples:m.vertexAlphaSamples});
  }
  for(const m of setup.materialAudit){
    if(m.alpha!==1||m.transparencyMode!==0||m.needAlphaBlending||m.forceDepthWrite!==true||m.disableDepthWrite===true||
      m.useAlphaFromAlbedoTexture||m.useAlphaFromDiffuseTexture||m.opacityTexture)
      stateFailures.push('material alpha/depth: '+m.name);
  }
  report.failures.push(...stateFailures);
  report.pageErrors=errors;
  if(errors.length) report.failures.push('Browser errors: '+errors.join('; '));
  report.limitations.push('This gate detects alpha/material/vertex-alpha/depth-write state and pixel changes caused by opaque normalization across 24 camera poses.');
  report.topologySummary=setup.meshAudit.map(m=>({name:m.name,...m.topology}))
    .sort((a,b)=>(b.nonManifoldEdges+a.inconsistentWindingEdges)-(a.nonManifoldEdges+b.inconsistentWindingEdges)||
      b.boundaryEdges-a.boundaryEdges||b.degenerateTriangles-a.degenerateTriangles||b.duplicateTriangles-a.duplicateTriangles);
  // Cross-mesh AABB overlap candidates: these do not prove triangle intersection,
  // but localize pairs whose world-space bounds occupy the same volume and may warrant
  // a targeted z-fighting/depth inspection. Keep every pair with meaningful overlap.
  const meshBounds=setup.meshAudit.map(m=>{
    const source=setup.meshAudit.find(x=>x.name===m.name);
    return source;
  });
  const pairCandidates=await page.evaluate(()=>{
    const root=window.__WORLDFORGE_REFERENCE__.activeModelRoot;
    const meshes=root.getChildMeshes(false).filter(m=>m&&!m.isDisposed?.()&&m.getTotalVertices()>0&&m.isEnabled()&&m.isVisible);
    const entries=meshes.map(mesh=>{mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo()?.boundingBox;if(!b)return null;return {name:mesh.name,min:b.minimumWorld.asArray(),max:b.maximumWorld.asArray()};}).filter(Boolean);
    const out=[];
    for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
      const a=entries[i],b=entries[j],d=[0,1,2].map(k=>Math.max(0,Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k])));
      if(d.some(v=>v<=1e-7))continue;
      const va=a.max.reduce((v,x,k)=>v*Math.max(0,x-a.min[k]),1),vb=b.max.reduce((v,x,k)=>v*Math.max(0,x-b.min[k]),1),iv=d.reduce((v,x)=>v*x,1),ratio=iv/Math.max(1e-12,Math.min(va,vb));
      if(ratio>=.025)out.push({a:a.name,b:b.name,overlapRatio:ratio,intersectionExtent:d.map(x=>Number(x.toFixed(6)))});
    }
    return out.sort((a,b)=>b.overlapRatio-a.overlapRatio).slice(0,160);
  });
  report.crossMeshOverlapCandidates=pairCandidates;
  report.crossMeshOverlapCandidateCount=pairCandidates.length;
  report.limitations.push('Topology edge counts are welded-position diagnostics; open boundaries can be intentional for authored surface parts and require per-part interpretation.');
  report.limitations.push('This gate still cannot prove absence of z-fighting or all GPU-specific defects; it identifies mesh-level topology anomalies for targeted review.');
  report.status=report.failures.length?'failed':'passed';
  await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  await page.screenshot({path:path.join(out,'viewer-final.png'),fullPage:true});
  console.log(JSON.stringify({status:report.status,meshCount:setup.meshCount,materialCount:setup.materialCount,views:report.views.length,failures:report.failures},null,2));
} catch(error) {
  report.status='error';report.failures.push(error.stack||String(error));
  await mkdir(out,{recursive:true});await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.error(error.stack||error);
} finally { await browser.close();await new Promise(resolve=>server.close(resolve)); }
if(report.status!=='passed') process.exit(1);
