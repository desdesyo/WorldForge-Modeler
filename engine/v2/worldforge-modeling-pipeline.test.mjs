import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  WORLD_FORGE_MODELING_PIPELINE_VERSION,
  getMandatoryModelingPipeline,
  getMandatoryMfgExecutionSteps
} from "./worldforge-modeling-pipeline.mjs";

const modelerHtml = readFileSync(new URL("./worldforge-reference.html", import.meta.url), "utf8");
const mfgWorkflow = readFileSync(new URL("./worldforge-mfg-workflow.mjs", import.meta.url), "utf8");
const githubRunner = readFileSync(new URL("../../scripts/worldforge-github-runner.mjs", import.meta.url), "utf8");
const independentBridge = readFileSync(new URL("../../scripts/worldforge-independent-command-bridge.mjs", import.meta.url), "utf8");

test("TEC-9 left and right profile source URLs stay synchronized between MFG import and independent runner",()=>{
  const left="https://cdn.rockislandauction.com/dev_cdn/2025/417.jpg";
  const right="https://cdn.rockislandauction.com/dev_cdn/2025/thumbs/417-1.jpg?cachebust=2019-09-19T17%3A05%3A53.000Z";
  assert.ok(modelerHtml.includes(left));
  assert.ok(modelerHtml.includes(right));
  const cameraHandlerStart=modelerHtml.indexOf("if(op==='VIEW.SET_CAMERA')");
  const cameraHandlerEnd=modelerHtml.indexOf("if(op==='VIEW.FRAME')",cameraHandlerStart);
  const cameraHandler=modelerHtml.slice(cameraHandlerStart,cameraHandlerEnd);
  assert.ok(cameraHandler.indexOf("camera.setTarget")<cameraHandler.indexOf("camera.alpha=command.alpha"),"VIEW.SET_CAMERA must set target before camera angles to avoid setTarget resetting the requested view.");
  assert.ok(modelerHtml.includes("getWorldForgeVisibleMeshBounds(mfgMeshes(root))"),"Camera limits must use visible authored meshes, not hidden helper/reference bounds.");
  assert.ok(modelerHtml.includes("getWorldForgeVisibleMeshBounds(meshes)"),"TEC-9 silhouette framing must use the exact visible mesh set being compared.");
  assert.ok(independentBridge.includes(left));
  assert.ok(independentBridge.includes(right));
  assert.ok(modelerHtml.includes("симметричный proxy"));
  assert.ok(independentBridge.includes("maxEdge=1600"));
  assert.ok(independentBridge.includes("image/jpeg"));
  assert.ok(independentBridge.includes('referer:"https://www.rockislandauction.com/detail/2025/417/intratec-tec9-semiautomatic-pistol-with-accessories"'));
  assert.ok(independentBridge.includes('referer:reference.referer'));
  assert.ok(independentBridge.includes("TEC-9 reference image did not decode"));
});

test("workflow template is versioned and ordered from references to acceptance", () => {
  const pipeline = getMandatoryModelingPipeline("tec9");
  assert.equal(pipeline.version, WORLD_FORGE_MODELING_PIPELINE_VERSION);
  assert.equal(pipeline.enforcement, "blocking");
  assert.equal(pipeline.stages[0].id, "method");
  assert.equal(pipeline.stages[1].id, "references");
  assert.equal(pipeline.stages.at(-2).id, "visual-review");
  assert.equal(pipeline.stages.at(-1).id, "acceptance");
  assert.ok(pipeline.stages.every((stage, index) => stage.order === index + 1 && stage.required));
  assert.equal(getMandatoryModelingPipeline("tec9-new-authored-master-r3").enforcement, "blocking");
  assert.equal(getMandatoryMfgExecutionSteps("tec9-new-authored-master-r3").length, 9);
});

test("hard-surface production plan uses the same mandatory stage order", () => {
  const steps = getMandatoryMfgExecutionSteps("tec9");
  assert.deepEqual(steps.map(step => step.tool), [
    "select_mfg_method", "verify_mfg_references", "verify_mfg_blockout",
    "verify_mfg_high_poly", "create_mfg_low_poly", "inspect_mfg_topology",
    "validate_mfg_uv", "bake_mfg_textures", "inspect_mfg_pbr"
  ]);
});

test("unsupported model types are guided, not falsely marked as hard-surface gates", () => {
  const pipeline = getMandatoryModelingPipeline("cat-figurine");
  assert.equal(pipeline.enforcement, "guided");
  assert.ok(pipeline.stages.every(stage => !stage.required));
  assert.deepEqual(getMandatoryMfgExecutionSteps("cat-figurine"), []);
});

test("hard-surface pipeline audit uses a real blocking comparison", () => {
  assert.match(modelerHtml, /if\(getMandatoryModelingPipeline\(activeModelId\)\.enforcement!==['"]blocking['"]\)/);
  assert.ok(modelerHtml.includes("mfgApproveVisualSimilarity"));
  assert.ok(modelerHtml.includes("activeMfgEvidence.visualReview?.approved!==true"));
  assert.ok(modelerHtml.includes("acceptance:'technical-and-visual'"));
  assert.ok(modelerHtml.includes("activeModelRoot.metadata?.worldForge?.mfgMethod?.key"));
  assert.ok(modelerHtml.includes("evidence.lowPoly.outputTriangles<evidence.lowPoly.sourceTriangles"));
  assert.ok(modelerHtml.includes("method-selection"));
  assert.ok(modelerHtml.includes("resolveWorldForgeAutopilot"));
  assert.ok(modelerHtml.includes("АВТОПИЛОТ · ТЕКУЩИЙ ЭТАП"));
  assert.ok(modelerHtml.includes("button.disabled=autopilot.currentStage!==stageId"));
  assert.doesNotMatch(modelerHtml, /if\(!getMandatoryModelingPipeline\(activeModelId\)\.enforcement===['"]blocking['"]\)/);
});

test("MFG Low Poly UV unwrap repairs simplifier output before UV validation",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.UV.UNWRAP_LOW_POLY')"));
 assert.ok(mfgWorkflow.includes("export function unwrapMfgTriangleAtlas"));
 assert.ok(modelerHtml.includes("inspectMfgUV(B,mfgMeshes(activeMfgLowPoly.root))"));
});

test("MFG UV unwrap command runs the six-chart atlas unwrap on the High Poly source",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.UV.UNWRAP')"));
 assert.ok(mfgWorkflow.includes("export function unwrapMfgTriangleAtlas"));
 assert.ok(modelerHtml.includes("const audit=inspectMfgUV(B,mfgMeshes(activeModelRoot))"));
});

test("MFG UV diagnostic exposes the real validation report through the command interface",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.UV.INSPECT')"));
 assert.ok(modelerHtml.includes("const report=mfgValidateUVOperation()"));
});

test("High Poly can be safely reopened through a typed command before downstream MFG work",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.HIGH_POLY.REOPEN')"));
 assert.ok(modelerHtml.includes("autopilot.currentStage!=='low-poly'"));
 assert.ok(modelerHtml.includes("activeMfgEvidence.highPolySnapshot=null"));
 assert.ok(modelerHtml.includes("persistTec9ReferenceEvidence();"));
});

test("MFG Blockout and High Poly evidence round-trips with the persisted GLB",()=>{
 assert.ok(modelerHtml.includes("mfgEvidence:activeMfgEvidence.modelId===activeModelId"));
 assert.ok(modelerHtml.includes("if(metadata.mfgEvidence&&typeof metadata.mfgEvidence==="+"\"object\""+")"));
 assert.ok(modelerHtml.includes("world.mfgEvidence={...(world.mfgEvidence||{})"));
 assert.ok(modelerHtml.includes("referenceAnalysis:activeMfgEvidence.referenceAnalysis||null"));
 assert.ok(modelerHtml.includes("referenceVerifications:activeMfgEvidence.referenceVerifications||{}"));
 assert.ok(modelerHtml.includes("if(op==='MFG.HIGH_POLY.SAVE')"));
});

test("Blockout snapshot is saved through the typed MFG command before autopilot verification",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.BLOCKOUT.SAVE')"));
 assert.ok(modelerHtml.includes("await saveMfgStage('blockout')"));
});

test("TEC-9 reference photos persist as project-linked remote image records visible in the MFG gallery",()=>{
 assert.ok(modelerHtml.includes("mfgReferenceUrls:activeModelRoot?.metadata?.worldForge?.mfgReferenceUrls||[]"));
 assert.ok(modelerHtml.includes("const remoteRefs=activeModelRoot?.metadata?.worldForge?.mfgReferenceUrls||[]"));
 assert.ok(modelerHtml.includes("storage:'project-metadata-url'"));
 assert.ok(modelerHtml.includes("await renderMyReferenceGallery()"));
 assert.ok(modelerHtml.includes("source.href=ref.sourceUrl||ref.url"));
});

test("TEC-9 reference photos enter and confirm only through typed MFG commands",()=>{
 assert.ok(modelerHtml.includes("if(op==='MFG.REFERENCE.IMPORT')"));
 assert.ok(modelerHtml.includes("if(op==='MFG.REFERENCE.CONFIRM')"));
 assert.ok(modelerHtml.includes("saveWorldForgeReferences"));
 assert.ok(modelerHtml.includes("referenceSetVerified=true"));
});

test("selected MFG method survives a fresh control-run import/export cycle",()=>{
 assert.ok(modelerHtml.includes("mfgMethod:activeModelRoot?.metadata?.worldForge?.mfgMethod||null"));
 assert.ok(modelerHtml.includes("if(metadata.mfgMethod)root.metadata="));
});

test("AUTOPILOT.RUN_CURRENT_STAGE executes exactly one allowed stage without the full-plan acceptance gate",()=>{
 const start=modelerHtml.indexOf("if(op==='AUTOPILOT.RUN_CURRENT_STAGE')");
 const end=modelerHtml.indexOf("if(op==='MODEL.INSPECT')",start);
 assert.ok(start>=0&&end>start);
 const handler=modelerHtml.slice(start,end);
 assert.ok(handler.includes("before.allowedActions.includes(stage.action)"));
 assert.ok(handler.includes("registry.execute(stage.action,{})"));
 assert.ok(handler.includes("const verified=after?.stages?.find(item=>item.id===stage.id)?.complete===true"));
 assert.doesNotMatch(handler,/runWorldForgePlan/);
});

test("browser fixture exercises typed applied mirror command",()=>{
 const runner=readFileSync(new URL("../../scripts/worldforge-github-runner.mjs",import.meta.url),"utf8");
 assert.ok(runner.includes("GEOMETRY.MIRROR_APPLY"));
 assert.ok(runner.includes("WF_TEST_MIRROR_HALF"));
 assert.ok(runner.includes("seamVertices!==3"));
});

test("persistent typed command center is mounted in the independent modeler",()=>{
 assert.ok(modelerHtml.includes("worldforge-command-database.mjs?v=35-region-inset"));
 assert.ok(modelerHtml.includes("window.worldForgeCommandCenter"));
 assert.ok(modelerHtml.includes("run_modeler_command"));
 assert.ok(modelerHtml.includes("commandManifest:activeModelRoot?worldForgeCommandManifest():null"));
 assert.ok(modelerHtml.includes("metadata.commandManifest"));
 assert.ok(modelerHtml.includes("worldForgeCommandInput"));
 assert.ok(modelerHtml.includes("PART.BIND"));
 assert.ok(modelerHtml.includes("GROUP.BIND"));
 assert.ok(modelerHtml.includes("TRANSFORM.APPLY"));
 assert.ok(modelerHtml.includes("GEOMETRY.DEFORM"));
 assert.ok(modelerHtml.includes("MATERIAL.ASSIGN"));
 assert.ok(modelerHtml.includes("worldforge-command-manifest:"));
 assert.ok(modelerHtml.includes("validateWorldForgeCommand"));
});

test("TEC-9 silhouette profile projection compensates for canvas aspect ratio",()=>{
 assert.ok(modelerHtml.includes("const aspect=canvas.width/Math.max(1,canvas.height)"));
 assert.ok(modelerHtml.includes("camera.orthoLeft=-extent*aspect"));
 assert.ok(modelerHtml.includes("camera.orthoRight=extent*aspect"));
 assert.ok(modelerHtml.includes("camera.orthoTop=extent"));
 assert.ok(modelerHtml.includes("camera.orthoBottom=-extent"));
});
test("TEC-9 geometry cannot bypass the reference-first command gates",()=>{
 assert.ok(modelerHtml.includes("worldforge-tec9-reference-policy.mjs?v=5-profile-orientation-diagnostics"));
 assert.ok(modelerHtml.includes("if(TEC9_GEOMETRY_MUTATION_OPS.includes(op)||op==='MFG.BLOCKOUT.SAVE'||op==='MFG.HIGH_POLY.SAVE')assertTec9ReferenceGate(op)"));
 assert.ok(modelerHtml.includes("if(op==='REFERENCE.ANALYZE')"));
 assert.ok(modelerHtml.includes("if(op==='REFERENCE.ALIGN')"));
 assert.ok(modelerHtml.includes("if(op==='REFERENCE.VERIFY')"));
 assert.ok(modelerHtml.includes("assertTec9ReferenceGate('accept_artifact')"));
 assert.ok(modelerHtml.includes("snapshot.referenceGeometrySignature=activeMfgEvidence.referenceVerifications"));
 assert.ok(modelerHtml.includes("assertWorldForgeCommandGeometryStage();"));
 assert.ok(modelerHtml.includes("auditTec9ReferenceInventory(remoteReferences)"));
 assert.ok(modelerHtml.includes("if(op==='REFERENCE.SILHOUETTE.CHECK')"));
 assert.ok(modelerHtml.includes("getTec9ReferenceComparisonOptions(viewId)"));
 assert.ok(modelerHtml.includes("getTec9ProfileCameraAlpha(viewId)"));
 assert.ok(modelerHtml.includes("orientationDiagnostics"));
 assert.ok(modelerHtml.includes("alternateCameraAndFlip"));
 assert.ok(modelerHtml.includes("перфорированный кожух"));
 assert.ok(modelerHtml.includes("createTec9SilhouetteEvidence"));
 assert.ok(modelerHtml.includes("captureTec9ProfileImageData"));
 assert.ok(modelerHtml.includes("scene.activeCameras=null"));
 assert.ok(modelerHtml.includes("camera.layerMask=0x0FFFFFFF"));
 assert.ok(modelerHtml.includes("scene.onAfterRenderObservable.addOnce"));
 assert.ok(modelerHtml.includes("const savedSpin=modelSpinEnabled"));
 assert.ok(modelerHtml.includes("modelSpinEnabled=false;stopInspectionTour()"));
 assert.ok(modelerHtml.includes("modelSpinEnabled=savedSpin"));
 assert.ok(modelerHtml.includes("try{scene.render();}catch(error)"));
 assert.ok(modelerHtml.includes("canvas.toDataURL('image/png')"));
 assert.ok(modelerHtml.includes("mesh.isVisible=false;mesh.visibility=0"));
 assert.ok(modelerHtml.includes("state.mesh.isEnabled?.()!==state.enabled"));
 assert.ok(modelerHtml.includes("storeTec9LocalReference"));
 assert.ok(modelerHtml.includes("loadTec9ReferenceImageData"));
 assert.ok(modelerHtml.includes("mfgLocalLeftReference"));
 assert.ok(modelerHtml.includes("mfgLocalRightReference"));
 assert.ok(modelerHtml.includes("referenceSilhouetteChecks:activeMfgEvidence.referenceSilhouetteChecks||{}"));
 assert.ok(modelerHtml.includes("referenceSilhouetteChecks:activeMfgEvidence.referenceSilhouetteChecks||{}"));
});


test("shared TEC-9 projects can be opened in the full editable workspace, not only the read-only picker",()=>{
 assert.ok(modelerHtml.includes("['picker','editor'].includes(view)"));
 assert.ok(modelerHtml.includes("view==='picker'?'picker-only':'editor-mode'"));
 assert.ok(modelerHtml.includes('id="viewerEditProject"'));
assert.ok(!modelerHtml.includes("editorModeNotice"), "editor mode must not add a separate banner or extra UI chrome");
 assert.ok(modelerHtml.includes('url.searchParams.set("view","editor")'));
 assert.ok(modelerHtml.includes('url.searchParams.set("editProject",select.value)'));
 assert.ok(modelerHtml.includes('op:"PROJECT.OPEN_SHARED",projectId:requestedSharedProjectId,version:requestedSharedVersion'));
});

test("TEC-9 reference-copy runner deforms parts in mesh-local space and scales the whole model by root transform",()=>{assert.ok(modelerHtml.includes("localBounds:localMinimum&&localMaximum"));assert.ok(githubRunner.includes("component.localBounds"));assert.ok(githubRunner.includes('space: "local"'));assert.ok(githubRunner.includes("const currentLength = worldBounds.max.x - worldBounds.min.x"));assert.ok(githubRunner.includes('op: "MODEL.ROOT.SCALE"'));assert.ok(githubRunner.includes("const b=component.worldBounds"));});

test("TEC-9 copy pass uses a root transform for global scale and local geometry bounds for part edits",()=>{assert.ok(modelerHtml.includes("MODEL.ROOT.SCALE"));assert.ok(modelerHtml.includes("activeModelRoot.scaling.set(next.x,next.y,next.z)"));assert.ok(githubRunner.includes('space: "local"'));assert.ok(githubRunner.includes('op: "MODEL.ROOT.SCALE"'));assert.ok(githubRunner.includes("component.worldBounds"));assert.ok(githubRunner.includes("const finalLengthMm = (finalBounds.maxX-finalBounds.minX)*1000"));});

test("TEC-9 reference profiles use the centralized per-view comparison policy",()=>{
 assert.ok(modelerHtml.includes("getTec9ReferenceComparisonOptions(viewId)"));
 assert.ok(modelerHtml.includes("getTec9ReferenceComparisonOptions"));
 assert.ok(modelerHtml.includes("getTec9ProfileCameraAlpha"));
 assert.ok(modelerHtml.includes("assertTec9ReferenceFirstAllowed"));
});

test("TEC-9 reference-copy runner opens the explicit editor route, never the picker viewer",()=>{assert.ok(githubRunner.includes("?view=editor&wfui=1.0&editProject="));assert.ok(githubRunner.includes("document.documentElement.classList.contains(\"editor-mode\")"));});

test("TEC-9 reference-copy runner uses the audit viewport and captures before/after profile frames",()=>{assert.ok(githubRunner.includes("width: 1600, height: 1100"));assert.ok(githubRunner.includes("&debugSilhouette=1"));assert.ok(githubRunner.includes("silhouette-before-"));assert.ok(githubRunner.includes("silhouette-after-"));});

test("TEC-9 silhouette refinements preserve attachment edges with top and rear pivots",()=>{assert.ok(githubRunner.includes('pivotMode: "top"'));assert.ok(githubRunner.includes('pivotMode: "rear"'));assert.ok(githubRunner.includes("y: max.y"));assert.ok(githubRunner.includes("x: min.x"));});

test("generic reference-driven authoring plan is wired to the typed command bridge and invalidated after post-QA edits",()=>{
 const planModule=readFileSync(new URL("./worldforge-authoring-plan.mjs",import.meta.url),"utf8");
 assert.ok(modelerHtml.includes("worldforge-authoring-plan.mjs?v=1-reference-driven-stage-runner"));
 for(const op of ["AUTHORING.REFERENCES.LIST","AUTHORING.PLAN.CREATE","AUTHORING.PLAN.INSPECT","AUTHORING.STAGE.COMPLETE"])assert.ok(modelerHtml.includes("if(op==='"+op+"')"));
 assert.ok(modelerHtml.includes("crypto.subtle.digest"));
 assert.ok(modelerHtml.includes("window.confirm(message)"));
 assert.ok(modelerHtml.includes("captureWorldForgeAuthoringGeometry()"));
 assert.ok(modelerHtml.includes("invalidateWorldForgeAuthoringQuality(reason)"));
 assert.ok(planModule.includes("WORLD_FORGE_AUTHORING_STAGES"));
 assert.ok(githubRunner.includes("fixture-reference-plan"));
 assert.ok(githubRunner.includes("Both reference views inspected and provenance checked."));
 assert.ok(githubRunner.includes("Disposable browser fixture visual acceptance gate"));
});
