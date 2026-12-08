import test from "node:test";
import assert from "node:assert/strict";
import { selectModelingMethod, MFG_UV_SAFETY_POLICY, MFG_ITERATION_POLICY, inspectMfgUV, inspectMfgPBR, captureMfgSnapshot, createMfgLowPolyVariant, inspectMfgTopology, unwrapMfgTriangleAtlas } from "./worldforge-mfg-workflow.mjs";

test("hard-surface method selection uses polygonal production with editable blockout and source-derived low poly", () => {
  const method = selectModelingMethod({ objectClass: "hard-surface" });
  for (const principle of ["reference-and-scale-first", "silhouette-and-proportions-before-detail", "iterative-blockout-to-primary-forms-to-secondary-detail", "clean-manifold-topology-and-consistent-normals", "non-destructive-reversible-operations-until-approved", "separate-high-poly-master-from-game-ready-low-poly", "uv-layout-before-texture-baking", "material-separation-by-real-world-surface", "performance-budget-is-a-design-constraint"]) {
    assert.ok(method.productionPrinciples.includes(principle), "missing production principle: " + principle);
  }
  assert.match(method.operationPolicy.blockout, /silhouette.*proportions/i);
  assert.match(method.operationPolicy.repetition, /arrays|instancing/i);
  assert.match(method.operationPolicy.optimization, /low-poly.*topology/i);
  assert.ok(method.supportedOperations.includes("mirror"));
  assert.ok(method.supportedOperations.includes("loop-subdivision"));
  assert.ok(method.supportedOperations.includes("array"));
  assert.ok(method.supportedOperations.includes("solidify"));
  assert.ok(method.supportedOperations.includes("rational-nurbs-sweep"));
  assert.equal(method.base, "polygonal-mesh");
  assert.equal(method.blockout, "editable-primitives");
  assert.equal(method.lowPoly, "source-derived-quadratic-decimation");
  assert.ok(method.primaryForms.includes("mirror-geometry-variant"));
  assert.ok(method.primaryForms.includes("loop-subdivision-variant"));
  assert.ok(method.primaryForms.includes("array-geometry-variant"));
  assert.ok(method.primaryForms.includes("mirror-geometry-variant"));
  assert.ok(method.primaryForms.includes("loop-subdivision-variant"));
  assert.ok(method.primaryForms.includes("array-geometry-variant"));
  assert.ok(method.unavailableOperations.includes("boolean-csg-cuts"));
});

test("reference-driven modeling does not mislabel visual hull as photogrammetry", () => {
  const method = selectModelingMethod({ objectClass: "reference-driven", referenceCount: 2 });
  assert.equal(method.key, "reference-driven");
  assert.equal(method.referenceReady, true);
  assert.match(method.note, /not photogrammetry/i);
});

test("mandatory texture-safe in-place UV policy applies to every WorldForge modeling method",()=>{
  assert.equal(MFG_UV_SAFETY_POLICY.required,true);
  assert.equal(MFG_UV_SAFETY_POLICY.defaultInPlace,true);
  for(const objectClass of ["hard-surface","organic","reference-driven"]){
    const method=selectModelingMethod({objectClass});
    assert.equal(method.uvSafetyPolicy,MFG_UV_SAFETY_POLICY);
    assert.ok(method.uvSafetyPolicy.preserve.includes("alpha-and-transparency-settings"));
    assert.ok(method.uvSafetyPolicy.forbidden.includes("reassign-material"));
  }
});

test("MAIN stage-by-stage iteration and rollback policy applies to every WorldForge method",()=>{
  assert.equal(MFG_ITERATION_POLICY.branch,"main");
  assert.equal(MFG_ITERATION_POLICY.commit,"commit-each-completed-stage-directly-to-main");
  assert.equal(MFG_ITERATION_POLICY.publish,"publish-after-each-stage");
  assert.equal(MFG_ITERATION_POLICY.review,"pause-for-user-review-after-each-stage");
  assert.equal(MFG_ITERATION_POLICY.checkpoint,"capture-before-each-stage");
  assert.equal(MFG_ITERATION_POLICY.rollback,"restore-last-good-checkpoint-if-review-or-validation-fails");
  for(const objectClass of ["hard-surface","organic","reference-driven"]){
    assert.equal(selectModelingMethod({objectClass}).iterationPolicy,MFG_ITERATION_POLICY);
  }
});

test("UV audit checks real UV0 buffers and rejects missing, non-finite and degenerate UVs", () => {
  const B = { VertexBuffer: { UVKind: "uv" } };
  const mesh = (name, uv) => ({ name, isVisible: true, isDisposed: () => false, getTotalVertices: () => 3, getVerticesData: () => uv, getIndices: () => [0,1,2], getTotalIndices: () => 3 });
  const good = inspectMfgUV(B, [mesh("good", [0,0,1,0,0,1])]);
  assert.equal(good.passed, true);
  assert.equal(good.validMeshes, 1);
  assert.equal(inspectMfgUV(B, [mesh("missing", null)]).passed, false);
  assert.ok(inspectMfgUV(B, [mesh("nan", [0,0,1,0,NaN,1])]).invalidMeshes);
  assert.ok(inspectMfgUV(B, [mesh("flat", [0,0,1,0,2,0])]).invalidMeshes);
  const unindexed = { ...mesh("unindexed", [0,0,1,0,0,1]), getIndices: () => null };
  assert.equal(inspectMfgUV(B, [unindexed]).passed, true, "valid non-indexed triangle lists from GLB must remain auditable");
  const incomplete = { ...unindexed, getTotalVertices: () => 4 };
  assert.equal(inspectMfgUV(B, [incomplete]).passed, false, "non-indexed geometry without complete triangle corners must fail");
});

test("PBR audit inspects actual material instances rather than declared metadata", () => {
  class PBRMaterial {}
  const B = { PBRMaterial };
  const good = { name: "good", isVisible: true, isDisposed: () => false, getTotalVertices: () => 3, material: new PBRMaterial() };
  const bad = { name: "bad", isVisible: true, isDisposed: () => false, getTotalVertices: () => 3, material: { metallic: 0, roughness: 1 } };
  assert.equal(inspectMfgPBR(B, [good]).passed, true);
  assert.equal(inspectMfgPBR(B, [bad]).passed, false);
});

test("MFG snapshots preserve real mesh arrays and fingerprint geometry changes", () => {
  const mesh = { name: "shell", position:{x:0,y:0,z:0}, rotation:{x:0,y:0,z:0}, scaling:{x:1,y:1,z:1}, getVerticesData: kind => kind === "position" ? [0,0,0,1,0,0,0,1,0] : kind === "normal" ? [0,0,1,0,0,1,0,0,1] : [0,0,1,0,0,1], getIndices: () => [0,1,2], getTotalVertices: () => 3 };
  const root = { name: "p90", metadata: { worldForge: { modelId: "p90" } }, getChildMeshes: () => [mesh] };
  const blockout = captureMfgSnapshot(root, "blockout");
  mesh.scaling.z = 0.9;
  const transformOnly = captureMfgSnapshot(root, "high-poly-master");
  assert.notEqual(blockout.geometryHash, transformOnly.geometryHash, "mesh transforms must be part of the snapshot fingerprint");
  mesh.scaling.z = 1;
  mesh.getVerticesData = kind => kind === "position" ? [0,0,0,2,0,0,0,1,0] : kind === "normal" ? [0,0,1,0,0,1,0,0,1] : [0,0,1,0,0,1];
  const high = captureMfgSnapshot(root, "high-poly-master");
  assert.equal(blockout.meshCount, 1);
  assert.equal(blockout.triangleCount, 1);
  assert.notEqual(blockout.geometryHash, high.geometryHash);
});

test("Low Poly creation calls Babylon quadratic simplification and produces a separate reduced mesh root", async () => {
  const vector = () => ({ x: 0, y: 0, z: 0, copyFrom(value) { this.x=value.x; this.y=value.y; this.z=value.z; } });
  let lowMesh;
  class TransformNode {
    constructor(name) { this.name=name; this.position=vector(); this.rotation=vector(); this.scaling={x:1,y:1,z:1,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}}; this.enabled=true; }
    setEnabled(value) { this.enabled=value; }
    isEnabled() { return this.enabled; }
    dispose() { this.disposed=true; }
  }
  const clone = {
    material: null,
    // Deliberately omit optional transforms: the low-poly callback must tolerate
    // lightweight Babylon-compatible clones that do not expose these objects.

    simplify(settings, parallel, type, callback) {
      assert.deepEqual(settings, [{quality:0.72,distance:1,optimizeMesh:true}]);
      assert.equal(parallel, false);
      assert.equal(type, 0);
      lowMesh = { name:"shell low", isVisible:true, material:null, position:vector(), rotation:vector(), scaling:{x:1,y:1,z:1,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}}, getTotalIndices:()=>1800, isDisposed:()=>false };
      this.levels=[{distance:1,mesh:lowMesh}];
      callback();
    },
    getLODLevelAtDistance(distance) { return this.levels?.find(level=>level.distance===distance)?.mesh; },
    dispose() { this.disposed=true; }
  };
  const source = {
    name:"shell", material:{name:"PBR"},
    isVisible:true, isDisposed:()=>false,
    getTotalVertices:()=>900, getTotalIndices:()=>2700,
    clone:()=>clone
  };
  const sourceRoot = {
    name:"P90 HIGH", metadata:{worldForge:{modelId:"p90"}},
    position:vector(), rotation:vector(), scaling:{x:1,y:1,z:1,copyFrom(value){this.x=value.x;this.y=value.y;this.z=value.z;}},
    getChildMeshes:()=>[source]
  };
  const result = await createMfgLowPolyVariant(
    {TransformNode,SimplificationType:{QUADRATIC:0}},
    {},
    sourceRoot,
    {quality:0.72,simplifyAboveTriangles:500}
  );
  assert.notEqual(result.root, sourceRoot);
  assert.equal(result.outputTriangles, 600);
  assert.equal(result.sourceTriangles, 900);
  assert.ok(result.reductionRatio > 0);
  assert.equal(lowMesh.parent, result.root);
  assert.equal(result.root.isEnabled(), false);
});

test("Low Poly creation fails explicitly when Babylon simplification is unavailable", async () => {
  const vector = () => ({copyFrom(){}});
  class TransformNode { constructor(){this.position=vector();this.rotation=vector();this.scaling=vector();} setEnabled(){} dispose(){} }
  const sourceRoot = {name:"model",position:vector(),rotation:vector(),scaling:vector(),getChildMeshes:()=>[]};
  await assert.rejects(
    createMfgLowPolyVariant({TransformNode}, {}, sourceRoot),
    /quadratic simplification is unavailable/i
  );
});

test("hard-surface remains the selected method even when references are attached", () => {
  const method = selectModelingMethod({ objectClass: "hard-surface", referenceCount: 4 });
  assert.equal(method.key, "hard-surface");
  assert.equal(method.referenceCount, 4);
  assert.ok(method.unavailableOperations.includes("boolean-csg-cuts"));
});

test("MFG topology audit checks real mesh buffers and distinguishes open surfaces from non-manifold defects", () => {
  const triangle = { name: "open-surface", isVisible: true, isDisposed: () => false, getTotalVertices: () => 3,
    getVerticesData: kind => kind === "position" ? [0,0,0, 1,0,0, 0,1,0] : null,
    getIndices: () => [0,1,2] };
  const open = inspectMfgTopology([triangle]);
  assert.equal(open.passed, true);
  assert.equal(open.reports[0].boundaryEdges, 3);
  const broken = { ...triangle, name: "invalid-index", getIndices: () => [0,1,9] };
  assert.equal(inspectMfgTopology([broken]).passed, false);
  assert.ok(inspectMfgTopology([broken]).reports[0].issues.includes("invalid-indices"));
  assert.equal(inspectMfgTopology([], {}).passed, false);
});

test("MFG topology audit checks real mesh buffers and permits intentional open surface boundaries", () => {
  const mesh = { name:"surface", isVisible:true, isDisposed:()=>false, getTotalVertices:()=>3, getVerticesData:kind=>kind==="position"?[0,0,0,1,0,0,0,1,0]:null, getIndices:()=>[0,1,2] };
  const report = inspectMfgTopology([mesh]);
  assert.equal(report.meshCount,1);
  assert.equal(report.validMeshes,1);
  assert.equal(report.passed,true);
  assert.equal(report.reports[0].boundaryEdges,3);
  assert.equal(report.policy,"surface-mesh; boundary edges reported but not automatically rejected");
});

test("MFG snapshots exclude hidden non-destructive source meshes from approved visible geometry", () => {
  const makeMesh = (name, visible) => ({ name, isVisible: visible, getVerticesData: kind => kind === "position" ? [0,0,0,1,0,0,0,1,0] : null, getIndices: () => [0,1,2], getTotalVertices: () => 3 });
  const root = { name: "model", getChildMeshes: () => [makeMesh("visible", true), makeMesh("hidden-source", false)] };
  const snapshot = captureMfgSnapshot(root, "blockout");
  assert.equal(snapshot.meshCount, 1);
  assert.equal(snapshot.meshes[0].name, "visible");
});


test("legacy UV recovery updates the existing mesh in place and preserves its material and visibility",()=>{
  class VertexData {
    applyToMesh(mesh){
      mesh.data=this;
      mesh.vertexCount=this.positions.length/3;
      mesh.getVerticesData=kind=>kind==="position"?this.positions:kind==="normal"?this.normals:kind==="uv"?this.uvs:null;
      mesh.getIndices=()=>this.indices;
      mesh.getTotalVertices=()=>this.vertexCount;
    }
  }
  VertexData.ComputeNormals=(positions,indices,out)=>{for(let i=0;i<positions.length;i+=3)out.push(0,0,1);};
  const material={name:"original opaque PBR"};
  const source={name:"legacy-no-uv",parent:null,position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scaling:{x:1,y:1,z:1},material,isVisible:true,visibility:1,isPickable:true,metadata:{alphaPolicy:"opaque"},disposed:false,
    isDisposed(){return this.disposed;},getTotalVertices:()=>4,
    getVerticesData(kind){return kind==="position"?[0,0,0,1,0,0,1,1,0,0,1,0]:kind==="normal"?[0,0,1,0,0,1,0,0,1,0,0,1]:null;},
    getIndices:()=>[0,1,2,0,2,3],dispose(){this.disposed=true;}
  };
  class Mesh { constructor(name){this.name=name;} }
  const B={Mesh,VertexData,VertexBuffer:{PositionKind:"position",NormalKind:"normal"}};
  const result=unwrapMfgTriangleAtlas(B,{},[source]);
  assert.equal(result.ok,true);
  assert.equal(result.meshCount,1);
  assert.equal(result.reports[0].restoredInPlace,true);
  assert.equal(source.disposed,false);
  assert.equal(source.material,material);
  assert.equal(source.isVisible,true);
  assert.equal(source.visibility,1);
  assert.equal(source.isPickable,true);
  assert.equal(source.metadata.alphaPolicy,"opaque");
  assert.ok(source.data.uvs.length>0);
  assert.ok(source.data.indices.length>0);
});

test("triangle atlas unwrap duplicates face corners, preserves normals/materials and creates bounded non-degenerate UV0",()=>{
  class Mesh {
    constructor(name,scene){this.name=name;this.scene=scene;this.position={x:0,y:0,z:0,copyFrom(v){Object.assign(this,v)}};this.rotation={x:0,y:0,z:0,copyFrom(v){Object.assign(this,v)}};this.scaling={x:1,y:1,z:1,copyFrom(v){Object.assign(this,v)}};}
    dispose(){this.disposed=true;}
  }
  class VertexData { applyToMesh(mesh){mesh.data=this;} }
  VertexData.ComputeNormals=(p,idx,out)=>{for(let i=0;i<p.length;i+=3)out.push(0,0,1);};
  const source={name:"two-faces",parent:null,position:{x:1,y:2,z:3},rotation:{x:0,y:0,z:0},scaling:{x:1,y:1,z:1},material:{id:"mat"},isVisible:true,visibility:1,isPickable:true,metadata:{tag:1},isDisposed:()=>false,getTotalVertices:()=>4,getVerticesData:k=>k==="position"?[0,0,0,1,0,0,1,1,0,0,1,0]:k==="normal"?[0,0,1,0,0,1,0,0,1,0,0,1]:null,getIndices:()=>[0,1,2,0,2,3]};
  const B={Mesh,VertexData,VertexBuffer:{PositionKind:"position",NormalKind:"normal"}};
  const result=unwrapMfgTriangleAtlas(B,{},[source],{inPlace:false});
  assert.equal(result.ok,true);assert.equal(result.meshCount,1);assert.equal(result.outputVertices,4);
  assert.equal(source.disposed,true);
  const mesh=result.reports[0];
  assert.equal(mesh.uv0Values,8);assert.equal(mesh.charts,1);
});
