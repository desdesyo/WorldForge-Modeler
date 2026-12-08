import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const html=readFileSync(new URL('./worldforge.html',import.meta.url),'utf8');
const referencePage=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
const materialAuthoring=readFileSync(new URL('./worldforge-material-authoring.mjs',import.meta.url),'utf8');
test('WorldForge editor exposes hierarchy, transform tools, duplication, deletion and undo',()=>{
 for(const id of ['objectList','selectedInfo','undoEdit','duplicateMesh','deleteMesh','clearSelection','transformGrid'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const mode of ['position','rotation','scale'])assert.match(html,new RegExp('data-gizmo="'+mode+'"'));
});
test('WorldForge project save/load preserves editable object transforms',()=>{
 assert.match(html,/worldforge-editor-project/);
 assert.match(html,/saveProject/);
 assert.match(html,/loadProject/);
 assert.match(html,/position:m\.position\.asArray\(\)/);
 assert.match(html,/rotation:m\.rotation\.asArray\(\)/);
 assert.match(html,/scaling:m\.scaling\.asArray\(\)/);
});
test('WorldForge editor provides a 20-angle model inspection capture set',()=>{
 assert.match(html,/id="capture20"/);
 assert.match(html,/id="capture20Panel"/);
 assert.match(html,/function makeAuditAngles\(\)/);
 assert.match(html,/function captureTwentyAngles\(\)/);
 assert.match(html,/for\(let i=0;i<8;i\+\+\)/);
 assert.match(html,/angleShots\.length=0/);
 assert.match(html,/worldforge-angle-/);
 assert.match(html,/preserveDrawingBuffer:true/);
});

test('WorldForge photo reference library is available to the editor and downstream modelers',()=>{
 assert.match(html,/id="addReference"/);
 assert.match(html,/id="referenceFiles" type="file" accept="image\/\*" multiple/);
 assert.match(html,/id="referenceShelf"/);
 assert.match(html,/saveWorldForgeReferences/);
 assert.match(html,/listWorldForgeReferences/);
 assert.match(html,/deleteWorldForgeReference/);
 assert.match(html,/worldforge-reference-store\.mjs/);
});
test('WorldForge editor keeps the top overlay and mobile controls compact',()=>{
 assert.match(html,/#bar\{position:fixed;z-index:5;top:5px/);
 assert.match(html,/max-height:43vh/);
 assert.match(html,/#panel button\{font-size:10px;padding:4px 6px/);
});

test('Reference Modeler and Multi-view consume the editor photo reference library',()=>{
 const referencePage=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
 const multiPage=readFileSync(new URL('./worldforge-multiview.html',import.meta.url),'utf8');
 assert.match(referencePage,/myReferenceGallery/);
 assert.match(referencePage,/listWorldForgeReferences/);
 assert.match(referencePage,/autoBuild:true,revokeUrl:true/);
 assert.match(multiPage,/savedRefs/);
 assert.match(multiPage,/listWorldForgeReferences/);
 assert.match(multiPage,/назначен/);
});
test('inline browser module has valid JavaScript syntax',()=>{
 const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
 assert.ok(match,'inline module script must exist');
 const dir=mkdtempSync(join(tmpdir(),'worldforge-editor-')),file=join(dir,'inline.mjs');
 try{writeFileSync(file,match[1]);const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});assert.equal(result.status,0,result.stderr||result.stdout)}
 finally{rmSync(dir,{recursive:true,force:true})}
});

test('WorldForge receives modeler GLBs and supports coordinate-based point placement',()=>{
 assert.match(html,/worldforge-bridge\.mjs/);
 assert.match(html,/getLatestGeneratedAsset/);
 assert.match(html,/subscribeGeneratedAssets/);
 assert.match(html,/setPlacementPoint/);
 assert.match(html,/objectRequest/);
 assert.match(html,/encodeURIComponent\(request\)/);
 assert.match(html,/ПОРУЧИТЬ СОЗДАНИЕ МОДЕЛИ МОДЕЛЬЕРУ/);
 assert.match(html,/markPlacementPoint\(point\)/);
 assert.match(html,/placePendingBridgeAsset\(\)/);
 assert.match(html,/SceneLoader\.ImportMeshAsync/);
});

test('models and terrain share one sculpting workflow and model assemblies stay grouped',()=>{
 for(const id of ['sculptMode','sculptRadius','sculptStrength','sculptTarget','toggleSculpt','sculptStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const mode of ['raise','lower','inflate','deflate','smooth','flatten'])assert.match(html,new RegExp('value="'+mode+'"'));
 assert.match(html,/applySurfaceBrush/);
 assert.match(html,/collectEditableGeometry/);
 assert.match(html,/restoreSurfaceSnapshots/);
 assert.match(html,/worldforge-unified-editing\.mjs/);
 assert.match(html,/function rootForPicked/);
 assert.match(html,/worldForgeAssetRoot:true/);
 assert.match(html,/new B\.GizmoManager\(scene\)/);
 assert.match(html,/gizmos\.attachToMesh\(selectedMesh\)/);
 assert.match(html,/POINTERMOVE/);
});

test('WorldForge terrain sculpting uses a vertical local brush with adjustable radius and raise/lower arrows',()=>{
 assert.match(html,/id="terrainRaise"/);
 assert.match(html,/id="terrainLower"/);
 assert.match(html,/id="sculptRadius" type="range"/);
 assert.match(html,/id="sculptRadiusValue"/);
 assert.match(html,/applyTerrainHeightBrush/);
 assert.match(html,/direction:terrainBrushDirection/);
 const brush=readFileSync(new URL('./worldforge-unified-editing.mjs',import.meta.url),'utf8');
 assert.match(brush,/dx=v\.x-point\.x,dz=v\.z-point\.z,d=Math\.hypot\(dx,dz\)/);
 assert.match(brush,/nextY=v\.y\+direction\*strength\*weight/);
});

test('WorldForge cartographer exposes terrain profiles, layered materials, bridges, collectors, biome scatter and navigation audit',()=>{
 for(const id of ['skyPreset','applySkyPreset','bridgeStyle','waterStartX','waterEndX','waterWidth','waterY','waterPreset','createWaterRibbon','terrainFeatureEndX','terrainFeatureEndZ','terrainFeature','applyTerrainFeature','applyTerrainLayers','createCartographyBridge','createArchCollector','scatterAuthoredBiome','auditNavigationSurface','cartographyStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/worldforge-cartography\.mjs/);
 assert.match(html,/applyTerrainProfile/);
 assert.match(html,/value="channel">Русло реки/);
 assert.match(html,/value="ridge-line">Линейный хребет/);
 assert.match(html,/buildTerrainLayerColors/);
 assert.match(html,/buildBridgeLayout/);
 assert.match(html,/buildArchCollectorGeometry/);
 assert.match(html,/buildNavigationSurface/);
 assert.match(html,/scatterAuthoredBiome/);
 assert.match(html,/id="biomeSources" multiple/);
 assert.match(html,/function getBiomeSourceAssets\(\)/);
 assert.match(html,/parts\.length===1/);
 assert.match(html,/sourceMeshes:sources\.map/);
 assert.match(html,/cartographyStructures,transforms/);
});

test('WorldForge project persistence includes terrain samples, sky and rebuildable structures',()=>{
 assert.match(html,/terrainSamples:terrainSamples\?Array\.from\(terrainSamples\):null/);
 assert.match(html,/cartographyStructures,transforms/);
 assert.match(html,/for\(const item of data\.cartographyStructures\|\|\[\]\)/);
 assert.match(html,/buildArchCollectorGeometry\(\{start:item\.entry/);
 assert.match(html,/createAtmosphericSky\(B,scene/);
 assert.match(html,/assetRecords=Array\.isArray\(data\.assets\)/);
});

test('Reference Modeler publishes a quality-gated GLB to the shared cartographer bridge',()=>{
 const referencePage=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
 const cartographer=readFileSync(new URL('./worldforge.html',import.meta.url),'utf8');
 assert.match(referencePage,/worldforge-bridge\.mjs/);
 assert.match(referencePage,/publishGeneratedAsset/);
 assert.match(referencePage,/publishCurrentModelToCartographer/);
 assert.match(referencePage,/id="sendToCartographer"/);
 assert.match(referencePage,/assertModelExportable\(qa\)/);
 assert.match(referencePage,/autoTransferPending/);
 assert.match(cartographer,/void receiveBridgeAsset\(\)/);
});

test('cartographer consumes each transferred GLB once and ignores stale bridge records',()=>{
 const bridge=readFileSync(new URL('./worldforge-bridge.mjs',import.meta.url),'utf8');
 const cartographer=readFileSync(new URL('./worldforge.html',import.meta.url),'utf8');
 assert.match(bridge,/record\.kind!==\x27cartography-plan\x27&&record\.blob instanceof Blob/);
 assert.match(bridge,/markGeneratedAssetConsumed/);
 assert.match(cartographer,/markGeneratedAssetConsumed\(record\.id\)/);
 assert.match(cartographer,/worldforge-bridge\.mjs\?v=5/);
 assert.match(cartographer,/collisionMode:'babylon-mesh-bounds'/);
 assert.match(cartographer,/node\.checkCollisions=true/);
  assert.match(cartographer,/shadow\.addShadowCaster\(node\)/);
  assert.match(cartographer,/importedNodes=\[\.\.\.\(imported\.transformNodes\|\|\[\]\),\.\.\.importedMeshes\]/);
  assert.ok(cartographer.includes("ImportMeshAsync(null,'',blobUrl,scene,undefined,'.glb')"));
  assert.ok(cartographer.includes("ImportMeshAsync(null,'',url,scene,undefined,'.glb')"));
});

test('WorldForge project save embeds GLB geometry and restores asset transforms',()=>{
 const bridge=readFileSync(new URL('./worldforge-bridge.mjs',import.meta.url),'utf8');
 assert.match(html,/worldforge-project-assets\.mjs\?v=1/);
 assert.match(html,/embeddedAssets/);
 assert.match(html,/GLBAsync/);
 assert.match(html,/data\.version===2/);
 assert.match(html,/worldForgeAssetId/);
 assert.match(html,/scene\.transformNodes/);
 assert.match(html,/saveProject:buildProjectFile/);
 assert.match(html,/placeAssetAtPoint/);
 assert.match(html,/doc\.editor=await buildProjectFile\(\)/);
 assert.match(html,/worldforge-bridge\.mjs\?v=5/);
 assert.match(bridge,/getGeneratedAssetById/);
});

test('WorldForge exposes the autonomous cartographer and persists its generated map plan',()=>{
 assert.match(html,/id="autocartographerBrief"/);
 assert.match(html,/id="runAutonomousCartographer"/);
 assert.match(html,/worldforge-autonomous-cartographer\.mjs/);
 assert.match(html,/buildAutonomousCartographyPlan/);
 assert.match(html,/createAutonomousRoadMesh/);
 assert.match(html,/buildingPlots/);
 assert.match(html,/filledAssetSlots/);
 assert.match(html,/selectAuthoredAssetSlot/);
 assert.match(html,/autonomousPlan:window\.__WORLDFORGE_AUTOCARTOGRAPHY__/);
});

test('WorldForge project restore rebuilds autonomous road surfaces and building plot outlines',()=>{
 assert.match(html,/item\.kind==="road"/);
 assert.match(html,/createAutonomousRoadMesh\(item\)/);
 assert.match(html,/data\.autonomousPlan\?\.buildingPlots/);
 assert.match(html,/createAutonomousBuildingPlotOutline\(plot\)/);
});

test('QA-passed cartography publishes a shared runtime navigation manifest',()=>{
 assert.match(html,/publishCartographyPlan\(plan\)/);
 assert.match(html,/runtimeProfile=\/poison river\|ядовит\|токсичн\/i\.test\(briefText\)/);
 const bridge=readFileSync(new URL('./worldforge-bridge.mjs',import.meta.url),'utf8');
 assert.match(bridge,/export async function publishCartographyPlan/);
 assert.match(bridge,/export async function getLatestCartographyPlan/);
});
test('game runtime consumes only bounds-compatible WorldForge navigation for Poison River A*',()=>{
 const engine=readFileSync(new URL('./engine.js',import.meta.url),'utf8');
 assert.match(engine,/getLatestCartographyPlan/);
 assert.match(engine,/adaptWorldForgeNavigationForRuntime/);
 assert.match(engine,/navigationGrid=adapted\.grid/);
 assert.match(engine,/worldforge-navigation-applied/);
});

test('shared bridge keeps navigation manifests separate from binary GLB delivery records',()=>{
 const bridge=readFileSync(new URL('./worldforge-bridge.mjs',import.meta.url),'utf8');
 assert.match(bridge,/record\.kind!==\x27cartography-plan\x27&&record\.blob instanceof Blob/);
 assert.match(bridge,/record\.kind===\x27cartography-plan\x27/);
});

test('authored tree GLB populates the reserved vegetation biome through instancing',()=>{
 assert.match(html,/scatterInstancedAsset\(source,sourceTargets/);
 assert.match(html,/worldForgeBiomeInstance:true/);
 assert.match(html,/filledAssetSlots=Array\.from\(new Set\(\[\.\.\.filled,\.\.\.slots\.map\(slot=>slot\.id\)\]\)\)/);
});

test('cartographer publishes GLB transforms and the Poison River runtime imports the authored assets',()=>{
 assert.match(html,/publishCartographyAssetPlacement/);
 assert.match(html,/runtimeAssetHandoff=await publishCartographyAssetPlacement/);
 const engine=readFileSync(new URL('./engine.js',import.meta.url),'utf8');
 assert.match(engine,/importWorldForgePlacedAssets\(BABYLON,scene,manifest,getGeneratedAssetById\)/);
 const importer=readFileSync(new URL('./worldforge-runtime-assets.mjs',import.meta.url),'utf8');
 assert.match(importer,/SceneLoader\.ImportMeshAsync/);
 assert.match(importer,/root\.clone\(/);
});

test('WorldForge exposes reversible UV atlas baking and paired 20-angle quality comparison',()=>{
 assert.match(html,/worldforge-uv-baker\.mjs\?v=2/);
 for(const id of ['uvBakeResolution','bakeSelectedModel','restoreUvBake','uvBakeStatus','bakeCompareGallery'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/bakeStaticMeshesToAtlas\(B,scene,targets/);
 assert.match(html,/commitBakedReplacement\(result\)/);
 assert.match(html,/restoreBakedReplacement\(activeUvBake\)/);
 assert.match(html,/compareBakeViews\(before,after\)/);
 assert.match(html,/makeAuditAngles\(\)/);
});

test('UV bake quality report exposes texel density and reversible source-state preservation',()=>{
 const baker=readFileSync(new URL('./worldforge-uv-baker.mjs',import.meta.url),'utf8');
 assert.match(baker,/estimatedTexelsPerTriangle/);
 assert.match(baker,/sourceStates/);
 assert.match(baker,/state\.enabled/);
 assert.match(baker,/state\.visibility/);
 assert.match(html,/средний SSIM/);
 assert.match(html,/restoreBakedReplacement\(activeUvBake\)/);
});


test('cartographer shares procedural PBR authoring and UV paint tools with the blue modeler',()=>{
 for(const id of ['cartographyMaterialStudio','materialTarget','materialPreset','materialColor','materialResolution','materialRoughness','materialMetallic','materialNormalStrength','createProceduralMaterial','materialLayerSelect','addMaterialLayer','toggleMaterialLayerVisibility','materialLayerOpacity','toggleMaterialLayerMask','materialPaintTarget','materialMaskMode','materialName','saveMaterialToLibrary','materialLibrarySelect','refreshMaterialLibrary','loadMaterialFromLibrary','materialBrushColor','materialBrushRadius','materialBrushOpacity','toggleMaterialPaint','undoMaterialPaint','exportMaterialTexture','materialStudioStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/worldforge-material-authoring\.mjs\?v=2-material-library/);
 assert.match(html,/createProceduralMaterial\(B,scene/);
 assert.match(html,/createMaterialLayerStack\(B,scene,created\.texture\)/);
 assert.match(html,/paintTextureAtUV\(activeLayer\?\.texture\|\|authoredTexture,uv/);
 assert.match(html,/paintMaterialMaskAtUV\(authoredLayerStack,uv/);
 assert.match(html,/paintPbrChannelAtUV\(authoredMaterial\?\.metallicTexture,uv/);
 assert.match(html,/id="materialPbrValue"/);
 assert.match(html,/ormTextureDataUrl:authoredMaterial\?\.metallicTexture/);
 assert.match(materialAuthoring,/useAmbientOcclusionFromMetallicTextureRed=true/);
 assert.match(materialAuthoring,/maskTextureDataUrl:layer\.maskTexture\?exportTextureDataUrl\(layer\.maskTexture\):null/);
 assert.match(html,/authoredLayerStack\?\.serialize/);
 assert.match(html,/terrainMaterial:authoredMaterialTarget==='terrain'[\s\S]*layers:authoredLayerStack\?\.serialize/);
 assert.match(html,/saveWorldForgeMaterial\(/);
 assert.match(html,/listWorldForgeMaterials\(/);
 assert.match(html,/getWorldForgeMaterial\(/);
 assert.match(html,/createMaterialFromDataUrl\(/);
 assert.match(html,/materialTarget.*terrain/);
 assert.match(html,/camera\.detachControl\(\$\('view'\)\)/);
 assert.doesNotMatch(html,/camera\.detachControl\(canvas\)/);
 assert.doesNotMatch(html,/canvas\.addEventListener\('pointerdown'/);
});


test('cartographer project embeds and restores authored terrain material textures',()=>{
 assert.match(html,/terrainMaterial:authoredMaterialTarget==='terrain'&&authoredTexture/);
 assert.match(html,/textureDataUrl:exportTextureDataUrl\(authoredTexture\),layers:authoredLayerStack\?\.serialize/);
 assert.match(html,/createMaterialFromDataUrl\(B,scene,data\.terrainMaterial\)/);
 assert.match(html,/applyMaterialToMeshes\(B,\[terrain\],restored\.material\)/);
 assert.match(html,/authoredMaterialTarget='terrain'/);
});

test('canonical Blueprint is integrated with cartography output and editor project persistence',()=>{
 assert.match(html,/worldforge-blueprint-adapters\.mjs/);
 assert.match(html,/cartographyPlanToBlueprint\(plan/);
 assert.match(html,/window\.__WORLDFORGE_BLUEPRINT__/);
 assert.match(html,/validateWorldForgeBlueprint/);
 assert.match(html,/data\.blueprint=window\.__WORLDFORGE_BLUEPRINT__/);
 assert.match(html,/doc\.blueprint=window\.__WORLDFORGE_BLUEPRINT__/);
 assert.match(html,/window\.__WORLDFORGE_BLUEPRINT__=validateWorldForgeBlueprint\(data\.blueprint\)/);
});

test('Blueprint source registry imports all three user drawings and selects the new grid plan',()=>{
 for(const id of ['blueprintSourcePanel','blueprintSourceType','blueprintSourceName','blueprintSourceDescription','blueprintExplicitOverride','blueprintEntityId','blueprintParameter','registerBlueprintSource','blueprintSourceList'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/registerBlueprintSource\(window\.__WORLDFORGE_BLUEPRINT__/);
 assert.match(html,/linkBlueprintSource\(next/);
 assert.match(html,/Параметры и координаты не привязаны автоматически/);
 for(const id of ['blueprintCandidateSource','blueprintCandidateEntity','blueprintCandidateParameter','blueprintCandidateValue','blueprintCandidateRegion','blueprintCandidateConfidence','blueprintCandidateNote','recordBlueprintCandidate','reconcileBlueprintCandidate','blueprintConflictId','blueprintResolveCandidateId','blueprintResolveNote','resolveBlueprintSourceConflict','blueprintSourceAudit'])assert.match(html,new RegExp('id=\\"'+id+'\\"'));
 assert.match(html,/addBlueprintParameterCandidate/);
 assert.match(html,/reconcileBlueprintParameter/);
 assert.match(html,/resolveBlueprintConflict/);
 assert.match(html,/id="importCanonicalBlueprintDrawing"/);
 assert.match(html,/importWorldForgeReferenceFromUrl/);
 assert.ok(html.includes('logs/IMG_20261204_215920.jpg'));
 assert.ok(html.includes('logs/IMG_20261205_193101.jpg'));
 assert.ok(html.includes('logs/IMG_20261206_133022.jpg'));
 assert.match(html,/role:'map-plan-grid'/);
 assert.match(html,/const candidate=\{columns:35,rows:70,worldWidth:1000,worldLength:2000/);
 assert.match(html,/blueprintGridColumns'\)\.value='35'/);
 assert.match(html,/role:'cross-section'/);
 assert.match(html,/function registerKnownMapClarifications/);
 assert.match(html,/function registerGridSketchCandidates/);
 assert.match(html,/function registerGridSketchBoundaryCandidates/);
 assert.match(html,/map-coordinate-frame/);
 assert.match(html,/midline-reference/);
 for(const id of ['zone-B','spawn-CT','spawn-T','zone-A','passage-bridge','passage-MID','passage-tunnel','streams-northwest','residential-mass','mountain-ridge-east','west-gorge-bank'])assert.match(html,new RegExp("id:'"+id+"'"));
 assert.match(html,/properties\.gridPosition/);
 assert.match(html,/не записывается в runtime position/);
 assert.match(html,/properties\.width',value:1000/);
 assert.match(html,/properties\.length',value:2000/);
 assert.match(html,/properties\.xMin',value:0/);
 assert.match(html,/properties\.xMax',value:1000/);
 assert.match(html,/properties\.yMin',value:0/);
 assert.match(html,/properties\.yMax',value:2000/);
 assert.match(html,/entityId:'mid-line'/);
 assert.match(html,/coordinateY',value:1000/);
 assert.match(html,/startX',value:0/);
 assert.match(html,/endX',value:1000/);
 assert.match(html,/peakElevationZ',value:300/);
 assert.match(html,/lowestElevationZ',value:-300/);
 assert.match(html,/user-river-axis-override/);
 assert.match(html,/properties\.axis',value:'X'/);
 assert.match(html,/properties\.crossingAxis',value:'Y'/);
 assert.match(html,/confirmed:false/);
 assert.match(html,/verifyBlueprintDrawingGridCandidate/);
 assert.match(html,/calibratedSource\.sourceRef\.gridCalibrationCandidate=\{\.\.\.candidate,confirmed:false/);
 assert.match(html,/independentImageMeasurement:false/);
 assert.match(html,/internal-grid-arithmetic-only/);
 assert.match(html,/reconcileRecordedBlueprintCandidates\(doc\)/);
 assert.match(html,/11 ориентиров и 2 трассы/);
 assert.match(html,/refreshBlueprintBoundaryStatus\(\)/);
 assert.match(html,/Новый лист 06\.12 выбран основным/);
 assert.match(html,/worldforge-blueprint-sources\.mjs\?v=2-parameter-reconciliation/);
});
test('Blueprint drawing digitizer exposes affine/projective calibration and explicit manual tracing',()=>{
 for(const id of ['openBlueprintDrawing','blueprintDrawingPreview','blueprintCalibrationFields','calibrateBlueprintDrawing','armBlueprintTrace','blueprintTraceId','blueprintTraceKind','blueprintTraceZ','commitBlueprintTrace','blueprintDigitizerStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/calibrateBlueprintDrawing\(doc/);
 assert.match(html,/traceBlueprintDrawingPoint\(doc/);
 assert.match(html,/traceBlueprintDrawingGridBoundary/);
 assert.match(html,/registerBlueprintGridBoundaryCandidate/);
 assert.match(html,/promoteBlueprintGridBoundaryCandidate/);
 assert.match(html,/saveBlueprintBoundaryCandidate/);
 for(const id of ['addBlueprintBoundaryVertex','undoBlueprintBoundaryVertex','commitBlueprintBoundary','blueprintBoundaryClosed','blueprintBoundaryVertices'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/blueprintBoundaryVertices\.push\(point\)/);
 assert.match(html,/ширина не выводилась/);
 assert.match(html,/data-cal-point="3"/);
 assert.match(html,/projective-калибровки/);
 assert.match(html,/верхний левый угол карты/);
 assert.match(html,/верхний правый угол карты/);
 assert.match(html,/нижний левый угол карты/);
 assert.match(html,/нижний правый угол карты/);
 assert.match(html,/world:\{x:1000,y:0\}/);
 assert.match(html,/world:\{x:0,y:2000\}/);
 assert.match(html,/world:\{x:1000,y:2000\}/);
 assert.match(html,/const count=4/);
 assert.match(html,/projective-калибровки перспективного фото основного плана/);
 assert.match(html,/необходимо отметить все четыре угла карты/);
 assert.match(html,/data-cal-point="3"/);
 assert.match(html,/projective-калибровки/);
 assert.match(html,/Никакие координаты не угадываются/);
});

test('WorldForge exposes manual Blueprint approval, deterministic scene assembly and runtime export',()=>{
 for(const id of ['approveWorldForgeBlueprint','assembleWorldForgeScene','exportWorldForgeRuntime','worldForgeAssemblyStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/cartographyPlanToArtifacts\(plan,blueprintResult\.blueprint\)/);
 assert.match(html,/createWorldForgeRuntimePackage\(assembled\)/);
});

test('QA-approved modeler GLB placement is recorded as a Blueprint model artifact with source provenance',()=>{
 assert.match(html,/modelRecordToArtifact\(/);
 assert.match(html,/metadata:record\.metadata\|\|\{\}/);
 assert.match(html,/worldToAuthorPosition\(blueprint/);
 assert.match(html,/modeler-output-/);
 assert.match(html,/Требуется повторное утверждение Blueprint/);
});


test('WorldForge Blueprint digitizer supports four-corner photos and notebook grid tracing',()=>{
 assert.match(html,/calibrateBlueprintDrawingGrid/);
 assert.match(html,/drawingGridToAuthorPosition|traceBlueprintDrawingGridPoint/);
 for(const id of ['blueprintGridColumns','blueprintGridRows','blueprintGridWidth','blueprintGridLength','calibrateBlueprintGrid','blueprintGridColumn','blueprintGridRow','commitBlueprintGridTrace'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/четырём углам/);
 assert.match(html,/по клеткам/);
 assert.doesNotMatch(html,/Сначала задай три известные точки/);
});

test('blue modeler exposes an executable NURBS curve workflow',()=>{
 assert.match(referencePage,/id="curveMethod"/);
 assert.match(referencePage,/value="nurbs"/);
 assert.match(referencePage,/id="nurbsDegree"/);
 assert.match(referencePage,/id="nurbsWeights"/);
 assert.match(referencePage,/curveMethod:\$\('curveMethod'\)\.value/);
 assert.match(referencePage,/createSweepMesh/);
});
test('MFG workbench exposes reversible Mirror, Loop Subdivision and Array operations',()=>{
 for(const id of ['mfgGeometryTarget','mfgGeometryAxis','mfgGeometrySpacing','mfgGeometryArrayCount','mfgLiveModifierType','mfgLiveLevels','mfgLiveOffset','mfgAddLiveModifier','mfgLiveModifierStack','mfgRefreshLiveModifierSource','mfgApplyLiveModifierStack','mfgDiscardLiveModifierStack','mfgInspectTopology'])assert.match(referencePage,new RegExp('id="'+id+'"'));
 assert.match(referencePage,/createMfgLiveModifierStack/);
 assert.match(referencePage,/mfgUpdateSelectedLiveModifier/);
 assert.match(referencePage,/mfgApplyLiveModifierStack/);
 assert.match(referencePage,/mfgCreateGeometryVariantOperation/);
 assert.match(referencePage,/invalidateMfgDerivedEvidence/);
});

test('current MAIN wires NURBS sweeps, reversible hard-surface geometry and topology audit',()=>{
 for(const id of ['curveMethod','nurbsDegree','nurbsWeights','mfgGeometryTarget','mfgLiveModifierType','mfgLiveLevels','mfgLiveOffset','mfgAddLiveModifier','mfgLiveModifierStack','mfgRefreshLiveModifierSource','mfgApplyLiveModifierStack','mfgDiscardLiveModifierStack','mfgInspectTopology'])assert.match(referencePage,new RegExp('id="'+id+'"'));
 assert.match(referencePage,/createSweepMesh/);
 assert.match(referencePage,/createMfgLiveModifierStack/);
 assert.match(referencePage,/mfgUpdateSelectedLiveModifier/);
 assert.match(referencePage,/inspectMfgTopology/);
 assert.ok(referencePage.includes("registry.register('create_mfg_geometry_variant'"));
 assert.ok(referencePage.includes("registry.register('inspect_mfg_topology'"));
});

test('live modifier stack is non-destructive, editable and agent-connected',()=>{
 assert.match(referencePage,/apply_mfg_modifier_stack/);
 assert.match(referencePage,/discard_mfg_modifier_stack/);
 assert.match(referencePage,/refresh_mfg_modifier_source/);
 assert.match(referencePage,/activeMfgLiveStack\.update/);
 assert.match(referencePage,/activeMfgLiveStack\.move/);
 assert.match(referencePage,/activeMfgLiveStack\.remove/);
 assert.match(referencePage,/activeMfgLiveStack\.refreshSource/);
});
