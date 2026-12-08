import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const html=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
const materialAuthoring=readFileSync(new URL('./worldforge-material-authoring.mjs',import.meta.url),'utf8');
const diamond=readFileSync(new URL('./worldforge-diamond-fork.mjs',import.meta.url),'utf8');
test('reference UI exposes automatic photo-to-3D action',()=>{
 assert.match(html,/id="autoCreate"/);
 assert.match(html,/segmentBackgroundAuto/);
 assert.match(html,/autoCreateModel\(\)/);
 assert.match(html,/ВЫБРАТЬ И СОЗДАТЬ 3D/);
});
test('modeler opens with a collapsed bottom drawer and exposes authored assets',()=>{
 assert.match(html,/id="toolDrawer"/);
 assert.match(html,/id="drawerHeader"[^>]*aria-expanded="false"/);
 assert.match(html,/id="drawerArrow"[^>]*>›</);
 assert.match(html,/aside\.open\{height:50dvh\}/);
 assert.match(html,/overflow-y:auto/);
 assert.match(html,/setDrawerOpen\(false\)/);
 assert.match(html,/id="drawerContent"/);
 assert.match(html,/main\{position:relative;width:100%;height:100%/);
 assert.match(html,/id="modelMenu"/);
 assert.match(html,/data-model="ballpoint-pen"/);
 assert.match(html,/data-model="mp5a3-r4"/);
 assert.match(html,/data-model="ak74"/);
 assert.match(html,/worldforge-ak74\.mjs\?v=20261205-solid-stock-opaque-r3/);
 assert.match(html,/modelId==='ak74'\?1\.65/);
 assert.match(html,/data-model="diamond-fork"/);
 assert.match(html,/createDiamondForkMeshes/);
 assert.match(html,/createMP5A3R4Meshes/);
 assert.match(html,/function openModel\(modelId(?:,\{catGeometry=null\}=\{\})?\)/);
 assert.match(html,/activeModelRoot/);
 assert.match(html,/setModelMetrics\(diamondForkModel\)/);
 assert.match(html,/id="batchModelQA"/);
 assert.match(html,/__WORLDFORGE_RUN_BATCH_MODEL_QA__/);
 assert.ok(html.includes('requiredViewCount:visual.requiredViewCount'));
 assert.ok(html.includes('async function runBatchModelQA()'));
 assert.ok(diamond.includes('const i = tineSpec.index;'));
 assert.match(html,/Четыре зубца/);
 assert.match(html,/diamondForkModel\.components/);
 assert.match(html,/get\('model'\)/);
 assert.match(html,/openModel\(startupModel\)/);
 assert.match(html,/['\"]diamond-fork['\"]\s*:\s*['\"]SOLO-diamond-fork['\"]/);
 assert.ok(diamond.includes('new B.PBRMaterial(name, scene)'));
 assert.ok(diamond.includes('m.environmentIntensity = 1.25'));
 assert.ok(diamond.includes('m.subSurface.isRefractionEnabled = true'));
 assert.ok(diamond.includes('m.alpha = alpha'));
 assert.match(diamond,/buildDiamondForkTineProfiles/);
 assert.match(diamond,/y:1\.18,z:-\.071/);
 assert.match(diamond,/tipSweep: \.071/);
});
test('blue modeler exposes the shared 3D surface sculpting core with stroke undo',()=>{
 assert.match(html,/id="modelSculptPanel"/);
 for(const id of ['modelSculptMode','modelSculptRadius','modelSculptStrength','toggleModelSculpt','undoModelSculpt','modelTerrainSize','modelTerrainSegments','createModelTerrain','modelSculptStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const mode of ['inflate','deflate','raise','lower','smooth','flatten'])assert.match(html,new RegExp('value="'+mode+'"'));
 assert.match(html,/worldforge-unified-editing\.mjs\?v=3-solidify/);
 assert.match(html,/applySurfaceBrush\(B,meshes,pick\.pickedPoint/);
 assert.match(html,/CreateGround\('WorldForge sculpt terrain'/);
 assert.match(html,/worldForgeSculptTarget:false/);
 assert.match(html,/createModelSculptTerrain/);
 assert.match(html,/camera\.detachControl\(\$\('view'\)\)/);
 assert.match(html,/restoreSurfaceSnapshots\(B,snapshots\)/);
 assert.match(html,/modelSculptStroke\.has\(snapshot\.mesh\)/);
});

test('blue modeler exposes procedural PBR material creation, UV painting, undo and texture export',()=>{
 for(const id of ['modelMaterialPanel','modelMaterialPreset','modelMaterialColor','modelMaterialResolution','modelMaterialRoughness','modelMaterialMetallic','modelMaterialNormalStrength','createModelMaterial','modelMaterialLayerSelect','addModelMaterialLayer','toggleModelMaterialLayerVisibility','modelMaterialLayerOpacity','toggleModelMaterialMask','modelPaintTarget','modelMaskMode','modelMaterialName','saveModelMaterialToLibrary','modelMaterialLibrarySelect','refreshModelMaterialLibrary','loadModelMaterialFromLibrary','modelPaintColor','modelPaintRadius','modelPaintOpacity','toggleModelPaint','undoModelPaint','exportModelTexture','modelMaterialStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/worldforge-material-authoring\.mjs\?v=2-material-library/);
 assert.match(html,/createProceduralMaterial\(B,scene/);
 assert.match(html,/applyMaterialToMeshes\(B,meshes,result\.material\)/);
 assert.match(html,/createMaterialLayerStack\(B,scene,result\.texture\)/);
 assert.match(html,/paintTextureAtUV\(activeLayer\?\.texture\|\|currentModelTexture,uv/);
 assert.match(html,/paintMaterialMaskAtUV\(currentModelLayerStack,uv/);
 assert.match(html,/paintPbrChannelAtUV\(currentModelMaterial\?\.metallicTexture,uv/);
 assert.match(html,/id="modelPbrValue"/);
 assert.match(html,/ormTextureDataUrl:currentModelMaterial\?\.metallicTexture/);
 assert.match(materialAuthoring,/useRoughnessFromMetallicTextureGreen=true/);
 assert.match(materialAuthoring,/maskTextureDataUrl:layer\.maskTexture\?exportTextureDataUrl\(layer\.maskTexture\):null/);
 assert.match(html,/currentModelLayerStack\?\.serialize/);
 assert.match(html,/captureTexturePixels\(paintTarget\|\|currentModelTexture\)/);
 assert.match(html,/restoreTexturePixels\(paintTarget\|\|currentModelTexture/);
 assert.match(html,/exportTextureDataUrl\(currentModelTexture\)/);
 assert.match(html,/saveWorldForgeMaterial\(/);
 assert.match(html,/listWorldForgeMaterials\(/);
 assert.match(html,/getWorldForgeMaterial\(/);
 assert.match(html,/createMaterialFromDataUrl\(/);
 assert.match(html,/get materialTextureReady\(\){return !!currentModelTexture}/);
 assert.match(html,/get materialNormalMapReady\(\){return !!currentModelMaterial\?\.bumpTexture}/);
 assert.match(html,/paintAtUV\(uv\){if\(!currentModelTexture\)/);
});

test('fullscreen, fill light and spin are independent viewport actions',()=>{
 assert.match(html,/<div id="modelQuickActions"[^>]*>[\s\S]*?<button id="fillLightBtn"/);
 assert.match(html,/<button id="fillLightBtn"[\s\S]*?<button id="spinModelBtn"[\s\S]*?<button id="fullscreenBtn"/);
 assert.match(html,/<div id="metricsPanel">\s*<span id="metrics">[\s\S]*?<\/span>\s*<select id="backgroundMode"/);
 assert.match(html,/#modelQuickActions\{[^}]*z-index:120/);
 assert.match(html,/#fullscreenBtn\{display:block;visibility:visible;opacity:1/);
 assert.match(html,/fullscreenButton\.addEventListener\('click'/);
 assert.match(html,/requestFullscreen\(\)/);
 assert.match(html,/exitFullscreen\(\)/);
 assert.match(html,/fullscreenchange/);
});
test('inline browser module has valid JavaScript syntax',()=>{
 const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
 assert.ok(match,'inline module script must exist');
 const dir=mkdtempSync(join(tmpdir(),'worldforge-ui-')),file=join(dir,'inline.mjs');
 try{writeFileSync(file,match[1]);const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});assert.equal(result.status,0,result.stderr||result.stdout)}
 finally{rmSync(dir,{recursive:true,force:true})}
});

test('generated hollow 3D components retain the cutout texture on mask geometry',()=>{assert.match(html,/auto-mask-texture/);assert.match(html,/createReliefMaskMesh/);assert.match(html,/useAlphaFromDiffuseTexture/)});

test('reference search automatically builds the first result while retaining alternatives',()=>{assert.match(html,/loadReference\(results\[0\]\.thumbnailUrl,results\[0\],\{autoBuild:true\}\)/);assert.match(html,/results\[0\]\.thumbnailUrl/)});

test('automatic builder uses mask-based mesh geometry rather than a solid outline extrusion',()=>{
 assert.match(html,/extractMaskComponents\(alphaMask/);
 assert.match(html,/createReliefMaskMesh\(/);
 assert.match(html,/extractColorRegions\(/);
 assert.match(html,/analyzeMaskPart\(/);
 assert.match(html,/holes\.length/);
 assert.doesNotMatch(html,/пока не вырезаются из сетки/);
});

test('blue reference modeler remains decoupled from cartographer internals through the shared asset bridge',()=>{
 assert.match(html,/sendToCartographer/);
 assert.match(html,/publishGeneratedAsset/);
 assert.match(html,/worldforge-bridge\.mjs/);
 assert.match(html,/worldforge-bridge\.mjs\?v=7/);
 assert.doesNotMatch(html,/worldforge\.html\?worldforgeReceive=1/);
 assert.doesNotMatch(html,/worldforge_cartographer/);
 assert.match(html,/exportGLBBase64/);
 assert.match(html,/data-model="gaming-monitor"/);
 assert.match(html,/createGamingMonitor/);
});

const stump=readFileSync(new URL('./forest-stump-statue-viewer.html',import.meta.url),'utf8');
test('forest stump moss hugs the bark and grass coverage is deterministic',()=>{
 assert.match(stump,/Conformal moss patch/);
 assert.doesNotMatch(stump,/CreateSphere\('Moss patch/);
 assert.match(stump,/grassCount=2200/);
 assert.match(stump,/goldenAngle=2\.399963229728653/);
});
const neonSign=readFileSync(new URL('./solo-ga-neon-sign-viewer.html',import.meta.url),'utf8');
test('closed neon glyph paths do not receive overlapping end caps',()=>{
 assert.match(neonSign,/const closed=path\.length>3&&B\.Vector3\.Distance\(path\[0\],path\[path\.length-1\]\)<1e-5/);
 assert.match(neonSign,/if\(closed\)path\.pop\(\)/);
 assert.match(neonSign,/closePath:closed/);
 assert.match(neonSign,/cap,/);
});
test('neon sign is published as a real GLB asset in the blue model library',()=>{
 const glb=readFileSync(new URL('./generated/solo-ga-neon-sign.glb',import.meta.url));
 assert.equal(glb.toString('utf8',0,4),'glTF');
 assert.ok(glb.length>200000);
 assert.match(html,/legacy-solo-ga-neon-sign/);
});
test('reworked legacy GLBs use fresh cache-busting URLs',()=>{
 assert.match(html,/forest-stump-diorama\.glb\?v=20261204-conformal-moss/);
 assert.match(html,/solo-ga-neon-sign\.glb\?v=20261204-closed-neon-loops/);
});

const cottage=readFileSync(new URL('./worldforge-cottage.mjs',import.meta.url),'utf8');
test('WorldForge exposes a native two-storey cottage and garage architecture workflow',()=>{
 assert.match(html,/data-model="cottage"/);
 assert.match(html,/data-model="legacy-solo-cottage"/);
 assert.match(html,/legacy-solo-cottage':\{file:'solo-cottage\.glb/);
 assert.match(html,/id="runAutonomousCottage"/);
 assert.match(html,/createCottageModel/);
 assert.match(html,/action:'build-cottage'/);
 assert.match(html,/14-view cottage visual QA/);
 assert.match(html,/registry\.register\('accept_artifact'/);
 assert.doesNotMatch(html,/accept_cottage/);
 assert.match(offline,/build-cottage/);
 assert.match(cottage,/parametric-architectural-mesh-authoring/);
 assert.match(cottage,/Garage door recessed panel/);
 assert.match(cottage,/Window recessed reveal/);
 assert.match(cottage,/expectedBounds:\[15\.5,8\.1,15\.5\]/);
});

const cat=readFileSync(new URL('./worldforge-cat-figurine.mjs',import.meta.url),'utf8');
const offline=readFileSync(new URL('./worldforge-offline-agent.mjs',import.meta.url),'utf8');
test('offline cat sculpture is available in the blue modeler and exports through the existing GLB path',()=>{
 assert.match(html,/data-model="cat-figurine"/);

 assert.match(html,/data-model="legacy-antique-casket-key"/);
 assert.match(html,/data-model="legacy-faceted-glass-tray"/);
 assert.match(html,/data-model="legacy-forest-stump-diorama"/);
 assert.match(html,/data-model="legacy-solo-ga-neon-sign"/);
 assert.match(html,/async function openLegacyModel/);
 assert.match(html,/SceneLoader\.ImportMeshAsync\(null,'\.\/generated\//);
 assert.match(html,/legacy-forest-stump-diorama/);
 assert.match(html,/createCatFigurine/);
 assert.match(html,/model\?\.metadata\?\.triangleCount/);
 assert.match(html,/setModelMetrics\(catFigurineModel\)/);
 assert.match(html,/SOLO-offline-cat-figurine/);
 assert.match(cat,/providerIndependent:\s*true/);
 assert.match(cat,/buildCatFigurineGeometry/);
});
test('offline geometry QA is persisted locally and does not require an AI provider or API key',()=>{
 assert.match(html,/id="offlineAudit"/);
 assert.match(html,/createIndexedDbOfflineTaskStore/);
 assert.match(html,/createOfflineTaskQueue/);
 assert.match(html,/action:'audit-batch'/);
 assert.match(offline,/IndexedDB/);
 assert.match(offline,/OFFLINE_TASK_ACTIONS/);
 assert.doesNotMatch(offline,/fetch\s*\(|XMLHttpRequest|eval\s*\(|child_process|spawnSync/);
});

test('legacy authored models are committed as valid GLB assets for the blue modeler',()=>{
 for(const name of ['antique-casket-key','faceted-glass-tray','forest-stump-diorama','solo-ga-neon-sign']){
  const bytes=readFileSync(new URL('./generated/'+name+'.glb',import.meta.url));
  assert.ok(bytes.length>5000,name+' GLB must not be empty');
  assert.equal(bytes.toString('ascii',0,4),'glTF',name+' must use GLB magic');
 }
});


test('all built-in reference models publish complete vertex, triangle and component metrics',async()=>{
 const source=readFileSync(new URL('./worldforge-reference.html',import.meta.url) ,'utf8');
 assert.match(source,/function setModelMetrics\(model\)/);
 for(const model of ['openedPen','mp5Model','ak74Model','diamondForkModel','tarrhunBottleModel','gamingMonitorModel','carWheelModel','catFigurineModel','cottageModel'])assert.match(source,new RegExp('setModelMetrics\\('+model+'\\)'));
 assert.match(source,/verts · '\+triangles\.toLocaleString\('ru-RU'\)\+' tris · '/);
});


test('reference browser smoke uses the full metrics contract for every model family',async()=>{
 const smoke=readFileSync(new URL('../../tools/worldforge-reference-smoke.mjs',import.meta.url),'utf8');
 for(const label of ['initial model','Diamond fork','MP5A3 R4','gaming monitor','car wheel'])assert.ok(smoke.includes("waitForModelMetrics(page,'"+label+"'"),'missing full-metrics wait for '+label);
 assert.doesNotMatch(smoke,/verts · \\d\+ деталей/);
 const batchSmoke=readFileSync(new URL('../../tools/worldforge-offline-cat-smoke.mjs',import.meta.url),'utf8');
 assert.match(batchSmoke,/batch\.completed!==expectedModelCount/);
 assert.doesNotMatch(batchSmoke,/models\.length!==11/);
});


test('blue modeler exposes persistent cross-model learning and user feedback controls',()=>{
 assert.match(html,/worldforge-learning-system\.mjs/);
 assert.match(html,/id="learningPanel"/);
 assert.match(html,/id="recordLearningFeedback"/);
 assert.match(html,/id="checkLearningRules"/);
 assert.match(html,/attachWorldForgeLearningBrief/);
 assert.match(html,/evaluateWorldForgeLearning/);
 assert.match(html,/WORLD_FORGE_REFERENCE_CASES/);
});


test('legacy training-reference GLBs cannot be overwritten by ordinary pushes',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/worldforge-legacy-export.yml',import.meta.url),'utf8');
 assert.match(workflow,/allow_reference_overwrite/);
 assert.match(workflow,/github\.event_name == 'workflow_dispatch'/);
 assert.doesNotMatch(workflow,/engine\/v2\/worldforge-reference\.html/);
});

const ak74=readFileSync(new URL('./worldforge-ak74.mjs',import.meta.url),'utf8');
test('AK-74 menu opens the rebuilt full-volume model at inspection scale',()=>{
 assert.match(html,/data-model="ak74"/);
 assert.match(html,/openModel\(startupModel\)/);
 assert.match(ak74,/solo-ak74-exterior-r2/);
 assert.match(ak74,/roundedBox\("receiver lower shell"/);
 assert.match(ak74,/sweptOval\("fixed wooden stock"/);
 assert.match(ak74,/sweptOval\("curved magazine shell"/);
 assert.match(ak74,/Close both ends/);
});


test('modeler exposes authored natural geometry generation for cartographer categories',()=>{
 assert.match(html,/worldforge-natural-assets\.mjs\?v=2/);
 assert.match(html,/id="modelAssetCategory"/);
 assert.match(html,/id="naturalAssetSeed"/);
 assert.match(html,/id="naturalAssetSize"/);
 assert.match(html,/id="generateNaturalAsset"/);
 assert.match(html,/function generateNaturalAsset\(\)/);
 assert.match(html,/createNaturalAssetMesh\(B,scene,category/);
 assert.match(html,/segments:\['grass','small-vegetation'\]\.includes\(category\)\?8:24/,'grass generators must receive their supported 2–12 segment range');
 assert.match(html,/worldForgeNaturalAssetSize/);
 assert.match(html,/camera\.radius=Math\.max\(1\.8,span\*2\.4\)/);
 assert.match(html,/material\.material\.backFaceCulling=false/);
 assert.match(html,/material\.material\.twoSidedLighting=true/);
});

test("typed command center is reachable through the direct browser control bridge and persists with model state",()=>{
 assert.ok(html.includes("worldforge-command-database.mjs?v=14-mfg-lowpoly-uv"));
 assert.match(html,/window\.worldForgeCommandCenter=Object\.freeze/);
 assert.match(html,/case "run_modeler_command"/);
 assert.match(html,/commandManifest:activeModelRoot\?worldForgeCommandManifest\(\):null/);
 assert.match(html,/metadata\.commandManifest\?\.schema/);
 assert.match(html,/commandHistory:activeModelId\?window\.worldForgeCommandCenter/);
 assert.match(html,/worldforge-command-history:/);
});


test('shared viewer opens the requested project without waiting for the shared-project index',()=>{
 assert.match(html,/const requestedSharedProjectId=sharedEditProjectId\|\|sharedProjectId/);
 assert.match(html,/queueMicrotask\(async\(\)=>\{[\s\S]*?openWorldForgeSharedProject\(requestedSharedProjectId/);
 assert.doesNotMatch(html,/refreshWorldForgeSharedProjects\(\)\.then\(async\(\)=>\{const requestedId/);
});

test('read-only shared viewer imports GLB asynchronously into the viewport without the editor workspace bridge',()=>{
 assert.match(html,/B\.SceneLoader\.ImportMeshAsync\(null,"",objectUrl,scene,undefined,"\.glb"\)/);
 assert.match(html,/activeModelId="shared:"\+id/);
 assert.match(html,/Не удалось загрузить модель:/);
 assert.match(html,/viewerLoadStatus/);
});

test('canonical WorldForge UI rejects legacy editor routes and locks to the reference picker version',()=>{
 assert.match(html,/const canonicalUi='1\.0'/,'the modeler must declare its single accepted UI version');
 assert.match(html,/view!=='picker'\|\|version!==canonicalUi/,'every legacy or unversioned route must be redirected');
 assert.match(html,/params\.set\('view','picker'\)/,'only the canonical picker view may open');
 assert.match(html,/params\.set\('wfui',canonicalUi\)/,'the canonical version marker must be enforced');
 assert.match(html,/document\.documentElement\.classList\.add\('picker-only'\)/,'the canonical compact UI must be active');
 assert.match(html,/html\.picker-only #drawerContent> :not\(\.viewer-picker-row\)/);
 assert.match(html,/class="viewer-picker-row"/);
 assert.match(html,/id="viewerProjectSelect"/);
 assert.match(html,/id="viewerOpenProject"/);
 assert.match(html,/project\.id==="tec9-r4-authored-independent-v2"/);
 assert.match(html,/openWorldForgeSharedProject\(select\.value,"latest",false\)/);
 assert.match(html,/html\.picker-only #inspectionPanel,html\.picker-only #metricsPanel/);
 assert.match(html,/id="openPen"/);
 assert.match(html,/id="modelMenu"/);
});
