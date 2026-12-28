import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs?v=16-explicit-foliage-category";

// Executable modeling-method router and MFG operations for the blue WorldForge modeler.
// This module performs mesh work and data validation; it is not a documentation-only policy layer.

export const MFG_UV_SAFETY_POLICY = Object.freeze({
  required: true,
  scope: "all-projects-and-modeling-methods",
  operation: "in-place-uv0-recovery",
  defaultInPlace: true,
  preserve: ["mesh-identity", "geometry-transform", "material-reference", "textures", "alpha-and-transparency-settings", "visibility", "pickability", "metadata"],
  forbidden: ["replace-source-mesh", "dispose-source-mesh", "reassign-material", "mutate-alpha", "mutate-transparency-mode", "drop-opacity-texture"],
  gate: "After in-place recovery, run UV0 audit; stop and restore checkpoint on failure before export or publication."
});

// Mandatory iteration protocol for every WorldForge project: reviewable MAIN commits with rollback.
export const MFG_ITERATION_POLICY = Object.freeze({
  branch: "main",
  scope: "all-worldforge-projects",
  stageUnit: "one-reviewable-change",
  checkpoint: "capture-before-each-stage",
  commit: "commit-each-completed-stage-directly-to-main",
  publish: "publish-after-each-stage",
  review: "pause-for-user-review-after-each-stage",
  rollback: "restore-last-good-checkpoint-if-review-or-validation-fails",
  routineVersions: "do-not-create-branches-or-replacement-project-versions",
  approvedProject: "continue-the-current-approved-project-in-place"
});

export const MFG_METHODS = Object.freeze({
  "hard-surface": Object.freeze({
    base: "polygonal-mesh",
    blockout: "editable-primitives",
    primaryForms: ["custom-polygon-mesh", "mirror-geometry-variant", "loop-subdivision-variant", "array-geometry-variant"],
    supportedOperations: ["polygonal-blockout", "mirror", "loop-subdivision", "array", "surface-sculpting", "solidify", "rational-nurbs-sweep", "parametric-lathe", "source-derived-low-poly", "uv0-audit", "baseColor-orm-bake", "pbr-inspection"],
    unavailableOperations: ["interactive-subdivision-modifier", "boolean-csg-cuts", "photogrammetry-reconstruction"],
    detail: ["component-isolation", "controlled-edge-treatment", "selective-sculpting-for-complex-surfaces"],
    lowPoly: "source-derived-quadratic-decimation",
    uv: "per-mesh-uv0-validation",
    bake: ["baseColor", "normal", "AO", "ORM"],
    note: "Photogrammetry is not inferred from a few photos; use it only when a real capture/reconstruction tool is available. UV rule for every project: recover UV0 in place on existing meshes; preserve the exact material/texture/alpha state; never use destructive replacement for UV repair.",
    productionPrinciples: [
      "reference-and-scale-first",
      "silhouette-and-proportions-before-detail",
      "iterative-blockout-to-primary-forms-to-secondary-detail",
      "clean-manifold-topology-and-consistent-normals",
      "non-destructive-reversible-operations-until-approved",
      "separate-high-poly-master-from-game-ready-low-poly",
      "uv-layout-before-texture-baking",
      "material-separation-by-real-world-surface",
      "performance-budget-is-a-design-constraint"
    ],
    operationPolicy: {
      blockout: "editable-coarse-meshes; validate silhouette, dimensions and proportions before detail",
      primaryForms: "custom polygon meshes, rational NURBS sweeps, reversible Mirror, Loop Subdivision and Array operations; generic edge-bevel and Boolean CSG tools are not yet exposed and must not be claimed",
      repetition: "parameterized arrays or instancing for repeated components, not duplicated hand-built geometry",
      organicForms: "sculpt or curve-based construction only for forms that benefit from it",
      optimization: "derive low-poly from approved high-poly, then inspect topology, UVs and shading"
    }
  }),
  organic: Object.freeze({
    base: "polygonal-mesh",
    blockout: "primitive-or-skeleton-base",
    primaryForms: ["sculpting", "remesh-only-when-needed"],
    supportedOperations: ["surface-sculpting", "solidify", "rational-nurbs-sweep", "parametric-lathe", "source-derived-low-poly", "uv0-audit", "baseColor-normal-ao-bake", "pbr-inspection"],
    detail: ["masked-sculpting", "surface-brushes"],
    lowPoly: "retopology-or-source-derived-decimation",
    uv: "per-mesh-uv0-validation",
    bake: ["baseColor", "normal", "AO"],
    productionPrinciples: [
      "reference-and-scale-first",
      "primary-volume-before-anatomical-detail",
      "iterative-sculpt-and-remesh-only-when-needed",
      "preserve-readable-silhouette",
      "separate-high-poly-master-from-game-ready-low-poly",
      "uv-layout-before-texture-baking",
      "performance-budget-is-a-design-constraint"
    ],
    operationPolicy: {
      blockout: "establish primary masses and silhouette before sculpt detail",
      primaryForms: "sculpting and controlled remeshing only when the surface requires it",
      optimization: "retopology or source-derived decimation followed by topology and shading inspection"
    }
  }),
  "reference-driven": Object.freeze({
    base: "polygonal-mesh",
    blockout: "silhouette-first-polygon-drawing",
    primaryForms: ["reference-aligned-mesh-construction"],
    detail: ["manual-completion-of-unseen-surfaces"],
    lowPoly: "source-derived-optimization",
    uv: "per-mesh-uv0-validation",
    bake: ["baseColor", "ORM"],
    note: "A single image does not reveal hidden sides. Multi-view visual hull is not photogrammetry.",
    productionPrinciples: [
      "reference-and-scale-first",
      "silhouette-and-proportions-before-detail",
      "manual-completion-of-unseen-surfaces",
      "iterative-validation-against-reference",
      "clean-topology-and-consistent-normals",
      "game-ready-optimization-after-form-approval"
    ],
    operationPolicy: {
      blockout: "align reference planes and construct the silhouette with editable polygon geometry",
      primaryForms: "build visible forms from measured proportions; do not invent hidden geometry as fact",
      detail: "add only details supported by references or explicitly approved design decisions",
      optimization: "preserve a high-detail source and derive a separately validated game-ready mesh"
    }
  })
});

export function selectModelingMethod({ objectClass = "hard-surface", referenceCount = 0 } = {}) {
  if (!Number.isInteger(referenceCount) || referenceCount < 0) throw new RangeError("referenceCount must be a non-negative integer.");
  const key = objectClass === "organic" ? "organic" : objectClass === "reference-driven" ? "reference-driven" : "hard-surface";
  return { key, ...MFG_METHODS[key], uvSafetyPolicy: MFG_UV_SAFETY_POLICY, iterationPolicy: MFG_ITERATION_POLICY, referenceCount, referenceReady: key !== "reference-driven" || referenceCount >= 2 };
}

function meshTriangles(mesh) {
  return Math.floor((mesh?.getTotalIndices?.() || 0) / 3);
}


export function inspectMfgTopology(meshes, { detectSelfIntersections = false, expectedClosed = false } = {}) {
  if (!Array.isArray(meshes)) throw new TypeError("A mesh array is required.");
  const reports = [];
  for (const mesh of meshes) {
    if (!mesh || mesh.isDisposed?.() || mesh.isVisible === false || mesh.getTotalVertices?.() <= 0) continue;
    const positions = mesh.getVerticesData?.("position");
    const indices = mesh.getIndices?.();
    if (!positions?.length || !indices?.length) {
      reports.push({ mesh: mesh.name || "unnamed", passed: false, issues: ["missing-position-or-index-buffer"] });
      continue;
    }
    const audit = inspectTriangleGeometry(positions, indices, {
      expectedClosed,
      expectedConnected: false,
      detectSelfIntersections
    });
    const issues = [];
    if (audit.nonFiniteVertices) issues.push("non-finite-vertices");
    if (audit.invalidIndices) issues.push("invalid-indices");
    if (audit.degenerateTriangles) issues.push("degenerate-triangles");
    if (audit.nonManifoldEdges) issues.push("non-manifold-edges");
    if (expectedClosed && !audit.closed) issues.push("open-shell");
    if (detectSelfIntersections && (!audit.selfIntersectionAuditComplete || audit.selfIntersectionCount)) issues.push("self-intersections-or-incomplete-audit");
    reports.push({
      mesh: mesh.name || "unnamed",
      passed: audit.valid && issues.length === 0,
      vertices: audit.vertexCount,
      triangles: audit.triangleCount,
      boundaryEdges: audit.boundaryEdges,
      nonManifoldEdges: audit.nonManifoldEdges,
      degenerateTriangles: audit.degenerateTriangles,
      connectedComponents: audit.connectedComponentCount,
      selfIntersectionCount: audit.selfIntersectionCount,
      issues,
      warnings: audit.warnings
    });
  }
  const invalid = reports.filter(report => !report.passed);
  return {
    passed: reports.length > 0 && invalid.length === 0,
    meshCount: reports.length,
    validMeshes: reports.length - invalid.length,
    invalidMeshes: invalid.length,
    reports,
    policy: expectedClosed ? "closed-shell" : "surface-mesh; boundary edges reported but not automatically rejected",
    checks: ["finite positions", "valid indices", "non-degenerate triangles", "manifold edge incidence", "optional closed-shell requirement"]
  };
}

export function inspectMfgUV(B, meshes) {
  if (!B?.VertexBuffer?.UVKind || !Array.isArray(meshes)) throw new TypeError("Babylon.js and a mesh array are required.");
  const reports = [];
  for (const mesh of meshes) {
    if (!mesh || mesh.isDisposed?.() || mesh.isVisible === false || mesh.getTotalVertices?.() <= 0) continue;
    const uv = mesh.getVerticesData?.(B.VertexBuffer.UVKind);
    const rawIndices = mesh.getIndices?.();
    const vertexCount = mesh.getTotalVertices?.() || 0;
    const indices = rawIndices?.length ? rawIndices : (vertexCount >= 3 && vertexCount % 3 === 0 ? Array.from({length: vertexCount}, (_, index) => index) : []);
    const issues = [];
    if (!indices.length || indices.length % 3 !== 0) issues.push("missing-or-invalid-triangle-indices");
    if (!uv) issues.push("missing-uv0");
    else {
      if (uv.length !== vertexCount * 2) issues.push("uv0-vertex-count-mismatch");
      for (let i = 0; i < uv.length; i++) {
        if (!Number.isFinite(uv[i])) { issues.push("non-finite-uv"); break; }
        if (uv[i] < -1e-5 || uv[i] > 1 + 1e-5) { issues.push("uv-out-of-bounds"); break; }
      }
      if (uv.length === vertexCount * 2) {
        for (let i = 0; i + 2 < indices.length; i += 3) {
          const a = indices[i] * 2, b = indices[i + 1] * 2, c = indices[i + 2] * 2;
          if ([a,b,c].some(index => index < 0 || index + 1 >= uv.length)) { issues.push("invalid-uv-index"); break; }
          const area = Math.abs((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[b + 1] - uv[a + 1]) * (uv[c] - uv[a]));
          if (!Number.isFinite(area) || area <= 1e-10) { issues.push("degenerate-uv-triangle"); break; }
        }
      }
    }
    reports.push({ mesh: mesh.name || "unnamed", vertices: vertexCount, triangles: meshTriangles(mesh), valid: issues.length === 0, issues });
  }
  const invalid = reports.filter(report => !report.valid);
  return {
    passed: reports.length > 0 && invalid.length === 0,
    meshCount: reports.length,
    validMeshes: reports.length - invalid.length,
    invalidMeshes: invalid.length,
    reports,
    checks: ["UV0 exists", "UV0 count matches vertices", "UV values finite", "UV values within 0..1", "UV triangles non-degenerate"],
    notChecked: ["UV island overlap", "seam quality", "texel density", "padding"]
  };
}


// GLOBAL TEXTURE-SAFETY RULE: UV recovery/unwrap edits the existing mesh in place by default.
// Never replace/dispose source meshes or mutate/reattach materials during UV repair.
// Deterministic six-chart cube-projection unwrap. Coincident face-corner vertices
// are welded by position+normal first, then split only at the six chart boundaries.
// This keeps each chart connected and avoids the per-triangle disconnected topology
// of the earlier fallback while retaining a bounded, non-overlapping chart layout.
export function unwrapMfgTriangleAtlas(B, scene, meshes, { padding = 0.025, maxVertices = 120000, inPlace = true } = {}) {
  if (!B?.Mesh || !B?.VertexData || !scene || !Array.isArray(meshes)) throw new TypeError("Babylon.js, scene and mesh array are required.");
  if (!(padding >= 0.005 && padding <= 0.1)) throw new RangeError("UV padding must be between 0.5% and 10%.");
  const reports = [];
  for (const source of meshes) {
    if (!source || source.isDisposed?.() || source.isVisible === false || source.getTotalVertices?.() <= 0) continue;
    const positions = source.getVerticesData?.(B.VertexBuffer.PositionKind || "position");
    const normals = source.getVerticesData?.(B.VertexBuffer.NormalKind || "normal");
    const indices = source.getIndices?.();
    if (!positions?.length || !indices?.length || indices.length % 3) throw new Error("Cannot unwrap malformed mesh: " + (source.name || "unnamed"));
    const weldedPositions=[], weldedNormals=[], weldedIndices=[], weldMap=new Map();
    const round = value => Math.round(value*1e6)/1e6;
    for (const sourceIndex of indices) {
      if (!Number.isInteger(sourceIndex)||sourceIndex<0||sourceIndex*3+2>=positions.length) throw new Error("Invalid source index in "+source.name);
      const px=positions[sourceIndex*3],py=positions[sourceIndex*3+1],pz=positions[sourceIndex*3+2];
      const nx=normals?.[sourceIndex*3]??0,ny=normals?.[sourceIndex*3+1]??0,nz=normals?.[sourceIndex*3+2]??0;
      const key=[px,py,pz,nx,ny,nz].map(round).join(",");
      let target=weldMap.get(key);
      if(target===undefined){target=weldedPositions.length/3;weldMap.set(key,target);weldedPositions.push(px,py,pz);weldedNormals.push(nx,ny,nz);}
      weldedIndices.push(target);
    }
    const triangles=weldedIndices.length/3;
    const chartForTri=[];
    const chartBounds=Array.from({length:6},()=>({minU:Infinity,minV:Infinity,maxU:-Infinity,maxV:-Infinity}));
    const project=(axis,x,y,z)=>axis===0?[z,y]:axis===1?[x,z]:[x,y];
    for(let tri=0;tri<triangles;tri++){
      const ids=weldedIndices.slice(tri*3,tri*3+3),p=ids.map(id=>[weldedPositions[id*3],weldedPositions[id*3+1],weldedPositions[id*3+2]]);
      const ab=p[1].map((v,i)=>v-p[0][i]),ac=p[2].map((v,i)=>v-p[0][i]);
      const n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      const axis=Math.abs(n[0])>=Math.abs(n[1])&&Math.abs(n[0])>=Math.abs(n[2])?0:Math.abs(n[1])>=Math.abs(n[2])?1:2;
      const sign=n[axis]>=0?0:1,chart=axis*2+sign;chartForTri.push(chart);
      for(const point of p){const [u,v]=project(axis,...point),b=chartBounds[chart];b.minU=Math.min(b.minU,u);b.maxU=Math.max(b.maxU,u);b.minV=Math.min(b.minV,v);b.maxV=Math.max(b.maxV,v);}
    }
    const columns=3,rows=2,cellW=1/columns,cellH=1/rows,padU=cellW*padding,padV=cellH*padding;
    const chartTransforms=chartBounds.map((b,chart)=>{
      if(!Number.isFinite(b.minU))return null;
      const col=chart%columns,row=Math.floor(chart/columns),rangeU=Math.max(1e-8,b.maxU-b.minU),rangeV=Math.max(1e-8,b.maxV-b.minV);
      const scale=Math.min((cellW-2*padU)/rangeU,(cellH-2*padV)/rangeV);
      const usedU=rangeU*scale,usedV=rangeV*scale;
      const offsetU=col*cellW+(cellW-usedU)/2,offsetV=row*cellH+(cellH-usedV)/2;
      return {axis:Math.floor(chart/2),minU:b.minU,minV:b.minV,scale,offsetU,offsetV};
    });
    const outputPositions=[],outputNormals=[],uvs=[],outIndices=[],cornerMap=new Map();
    for(let tri=0;tri<triangles;tri++){
      const chart=chartForTri[tri],transform=chartTransforms[chart];
      for(let corner=0;corner<3;corner++){
        const sourceId=weldedIndices[tri*3+corner],key=sourceId+":"+chart;
        let outputId=cornerMap.get(key);
        if(outputId===undefined){
          outputId=outputPositions.length/3;cornerMap.set(key,outputId);
          const x=weldedPositions[sourceId*3],y=weldedPositions[sourceId*3+1],z=weldedPositions[sourceId*3+2];
          const [u,v]=project(transform.axis,x,y,z);
          outputPositions.push(x,y,z);
          outputNormals.push(weldedNormals[sourceId*3],weldedNormals[sourceId*3+1],weldedNormals[sourceId*3+2]);
          uvs.push(transform.offsetU+(u-transform.minU)*transform.scale,transform.offsetV+(v-transform.minV)*transform.scale);
        }
        outIndices.push(outputId);
      }
    }
    if(outputPositions.length/3>maxVertices)throw new RangeError("UV unwrap exceeds vertex budget for "+source.name+": "+outputPositions.length/3);
    const target=inPlace?source:new B.Mesh((source.name||"mesh")+" · UV0 Atlas",scene),data=new B.VertexData();
    data.positions=outputPositions;data.indices=outIndices;data.uvs=uvs;
    if(outputNormals.length===outputPositions.length)data.normals=outputNormals;
    else{data.normals=[];B.VertexData.ComputeNormals(outputPositions,outIndices,data.normals);}
    data.applyToMesh(target,true);
    if(!inPlace){
      target.parent=source.parent||null;
      if(target.position?.copyFrom&&source.position)target.position.copyFrom(source.position);
      if(target.rotation?.copyFrom&&source.rotation)target.rotation.copyFrom(source.rotation);
      if(target.scaling?.copyFrom&&source.scaling)target.scaling.copyFrom(source.scaling);
      if(source.rotationQuaternion?.clone)target.rotationQuaternion=source.rotationQuaternion.clone();
      target.material=source.material||null;target.isVisible=source.isVisible;target.visibility=source.visibility;target.isPickable=source.isPickable;
    }
    target.metadata={...(source.metadata||{}),worldForgeUV:{method:"six-chart-cube-projection",sourceMesh:source.name,triangles,charts:chartTransforms.filter(Boolean).length,padding,vertexWeld:"position+normal",restoredInPlace:inPlace}};
    if(!inPlace){if(typeof source.dispose==="function")source.dispose(false,false);else source.disposed=true;}
    reports.push({source:source.name,output:target.name,triangles,sourceVertices:positions.length/3,vertices:outputPositions.length/3,charts:chartTransforms.filter(Boolean).length,uv0Values:uvs.length,padding,restoredInPlace:inPlace,passed:true});
  }
  return {ok:reports.length>0,method:"six-chart-cube-projection",meshCount:reports.length,triangleCount:reports.reduce((n,x)=>n+x.triangles,0),outputVertices:reports.reduce((n,x)=>n+x.vertices,0),reports,limitations:["chart projection may overlap on folded/self-occluding surfaces","texel density and pixel padding require a later texture-resolution audit","UV seams are split at six dominant-normal chart boundaries"]};
}

export function inspectMfgPBR(B, meshes) {
  if (!B || !Array.isArray(meshes)) throw new TypeError("Babylon.js and a mesh array are required.");
  const reports = [];
  for (const mesh of meshes) {
    if (!mesh || mesh.isDisposed?.() || mesh.isVisible === false || mesh.getTotalVertices?.() <= 0) continue;
    const materials = mesh.material?.subMaterials || [mesh.material];
    for (const material of materials.filter(Boolean)) {
      const isPBR = !!B.PBRMaterial && material instanceof B.PBRMaterial;
      reports.push({
        mesh: mesh.name || "unnamed",
        material: material.name || "unnamed",
        isPBR,
        metallic: Number.isFinite(material.metallic) ? material.metallic : null,
        roughness: Number.isFinite(material.roughness) ? material.roughness : null,
        hasAlbedoTexture: !!material.albedoTexture,
        hasMetallicTexture: !!material.metallicTexture,
        hasAmbientTexture: !!material.ambientTexture
      });
    }
  }
  return { passed: reports.length > 0 && reports.every(report => report.isPBR), materialCount: reports.length, reports };
}

export async function createMfgLowPolyVariant(B, scene, sourceRoot, { quality = 0.72, simplifyAboveTriangles = 120 } = {}) {
  if (!B?.TransformNode || !scene || !sourceRoot?.getChildMeshes) throw new TypeError("A Babylon scene and source model root are required.");
  if (!(quality > 0 && quality < 1)) throw new RangeError("Low-poly quality must be between 0 and 1.");
  if (typeof B.SimplificationType?.QUADRATIC !== "number") throw new Error("Babylon quadratic simplification is unavailable; low-poly creation is blocked, not simulated.");
  const sources = sourceRoot.getChildMeshes(false).filter(mesh => mesh && !mesh.isDisposed?.() && mesh.isVisible !== false && mesh.getTotalVertices?.() > 0);
  if (!sources.length) throw new Error("The high-poly source has no visible meshes.");
  const lowRoot = new B.TransformNode((sourceRoot.name || "model") + " · LOW POLY", scene);
  lowRoot.position.copyFrom(sourceRoot.position);
  lowRoot.rotation.copyFrom(sourceRoot.rotation);
  lowRoot.scaling.copyFrom(sourceRoot.scaling);
  const output = [];
  try {
    for (const source of sources) {
      const clone = source.clone((source.name || "mesh") + " · low source", null, true);
      if (!clone) throw new Error("Could not preserve source mesh " + source.name + ".");
      clone.parent = null;
      clone.material = source.material;
      const before = meshTriangles(source);
      if (before >= simplifyAboveTriangles && typeof clone.simplify === "function" && typeof clone.getLODLevelAtDistance === "function") {
        const simplified = await new Promise((resolve, reject) => {
          let settled = false;
          const finish = (fn, value) => { if (settled) return; settled = true; fn(value); };
          try {
            clone.simplify([{ quality, distance: 1, optimizeMesh: true }], false, B.SimplificationType.QUADRATIC, () => {
              const low = clone.getLODLevelAtDistance?.(1);
              if (!low || low.isDisposed?.()) return finish(reject, new Error("Babylon simplifier returned no low-poly mesh for " + source.name + "."));
              // Babylon's simplifier may return a mesh without local transform objects
              // in lightweight/test implementations. Copy only complete source/target pairs.
              const copyTransform = (target, source) => {
                if (!target || !source || ![source.x, source.y, source.z].every(Number.isFinite)) return;
                if (typeof target.copyFrom === "function") target.copyFrom(source);
                else if (["x", "y", "z"].every(key => key in target)) {
                  target.x = source.x; target.y = source.y; target.z = source.z;
                }
              };
              copyTransform(low.position, clone.position);
              copyTransform(low.rotation, clone.rotation);
              copyTransform(low.scaling, clone.scaling);
              if (clone.rotationQuaternion?.clone && low.rotationQuaternion !== undefined) low.rotationQuaternion = clone.rotationQuaternion.clone();
              low.name = (source.name || "mesh") + " · LOW";
              low.parent = lowRoot;
              low.material = source.material;
              low.isVisible = true;
              low.metadata = { ...(low.metadata || {}), worldForgeMfg: { kind: "low-poly", sourceMesh: source.name, sourceTriangles: before, quality } };
              output.push(low);
              clone.dispose(false, false);
              finish(resolve, low);
            });
          } catch (error) { finish(reject, error); }
        });
        if (!simplified) throw new Error("Low-poly generation failed for " + source.name + ".");
      } else {
        clone.name = (source.name || "mesh") + " · LOW";
        clone.parent = lowRoot;
        clone.isVisible = true;
        clone.metadata = { ...(clone.metadata || {}), worldForgeMfg: { kind: "low-poly-preserved-detail", sourceMesh: source.name, sourceTriangles: before, quality: 1 } };
        output.push(clone);
      }
    }
    const beforeTriangles = sources.reduce((sum, mesh) => sum + meshTriangles(mesh), 0);
    const afterTriangles = output.reduce((sum, mesh) => sum + meshTriangles(mesh), 0);
    if (!output.length || afterTriangles <= 0 || afterTriangles > beforeTriangles) throw new Error("Low-poly candidate did not reduce or preserve the source triangle budget.");
    lowRoot.metadata = {
      worldForgeMfg: {
        kind: "low-poly-candidate",
        sourceModel: sourceRoot.metadata?.worldForge?.modelId || sourceRoot.name || "unknown",
        sourceMeshCount: sources.length,
        outputMeshCount: output.length,
        sourceTriangles: beforeTriangles,
        outputTriangles: afterTriangles,
        reductionRatio: 1 - afterTriangles / beforeTriangles,
        quality,
        status: afterTriangles < beforeTriangles ? "reduced-candidate" : "preserved-no-reduction"
      }
    };
    lowRoot.setEnabled(false);
    return { root: lowRoot, meshes: output, sourceMeshCount: sources.length, outputMeshCount: output.length, sourceTriangles: beforeTriangles, outputTriangles: afterTriangles, reductionRatio: 1 - afterTriangles / beforeTriangles };
  } catch (error) {
    lowRoot.dispose(false, true);
    throw error;
  }
}


export function captureMfgSnapshot(root, stage) {
  if (!root?.getChildMeshes || !["blockout", "high-poly-master"].includes(stage)) throw new TypeError("A model root and supported MFG snapshot stage are required.");
  const meshes = root.getChildMeshes(false).filter(mesh => mesh && !mesh.isDisposed?.() && mesh.isVisible !== false && mesh.getTotalVertices?.() > 0);
  if (!meshes.length) throw new Error("Cannot preserve an empty model stage.");
  const records = meshes.map(mesh => {
    const positions = mesh.getVerticesData?.("position");
    const indices = mesh.getIndices?.();
    if (!positions?.length || !indices?.length) throw new Error("Mesh " + mesh.name + " has no exportable geometry.");
    const normals = mesh.getVerticesData?.("normal");
    const uv0 = mesh.getVerticesData?.("uv");
    return {
      name: mesh.name || "unnamed",
      positions: Array.from(positions),
      indices: Array.from(indices),
      normals: normals ? Array.from(normals) : null,
      uv0: uv0 ? Array.from(uv0) : null,
      transform: {
        position: mesh.position ? { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z } : null,
        rotation: mesh.rotation ? { x: mesh.rotation.x, y: mesh.rotation.y, z: mesh.rotation.z } : null,
        scaling: mesh.scaling ? { x: mesh.scaling.x, y: mesh.scaling.y, z: mesh.scaling.z } : null
      },
      material: mesh.material ? {
        name: mesh.material.name || "unnamed",
        className: mesh.material.getClassName?.() || mesh.material.constructor?.name || "unknown",
        metallic: Number.isFinite(mesh.material.metallic) ? mesh.material.metallic : null,
        roughness: Number.isFinite(mesh.material.roughness) ? mesh.material.roughness : null
      } : null
    };
  });
  let geometryHash = 2166136261;
  for (const mesh of records) {
    for (const value of mesh.positions) geometryHash = Math.imul(geometryHash ^ (Math.round(value * 1000000) >>> 0), 16777619) >>> 0;
    for (const value of mesh.indices) geometryHash = Math.imul(geometryHash ^ value, 16777619) >>> 0;
    for (const transform of Object.values(mesh.transform || {})) for (const value of Object.values(transform || {})) if (Number.isFinite(value)) geometryHash = Math.imul(geometryHash ^ (Math.round(value * 1000000) >>> 0), 16777619) >>> 0;
  }
  return {
    id: (root.metadata?.worldForge?.modelId || root.name || "model") + ":" + stage + ":" + Date.now(),
    modelId: root.metadata?.worldForge?.modelId || root.name || "model",
    stage,
    createdAt: new Date().toISOString(),
    geometryHash: geometryHash.toString(16).padStart(8, "0"),
    meshCount: records.length,
    vertexCount: records.reduce((sum, mesh) => sum + mesh.positions.length / 3, 0),
    triangleCount: records.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0),
    meshes: records
  };
}

export async function persistMfgSnapshot(snapshot) {
  if (!snapshot?.id || !Array.isArray(snapshot.meshes) || !snapshot.meshes.length) throw new TypeError("A complete geometry snapshot is required.");
  if (!globalThis.indexedDB) throw new Error("IndexedDB is unavailable; MFG source preservation cannot be claimed.");
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("worldforge-mfg-versions", 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("snapshots")) database.createObjectStore("snapshots", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open MFG version storage."));
  });
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("snapshots", "readwrite");
      transaction.objectStore("snapshots").put(snapshot);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("Could not persist MFG snapshot."));
      transaction.onabort = () => reject(transaction.error || new Error("MFG snapshot transaction aborted."));
    });
  } finally { db.close(); }
  return { id: snapshot.id, stage: snapshot.stage, meshCount: snapshot.meshCount, vertexCount: snapshot.vertexCount, triangleCount: snapshot.triangleCount, geometryHash: snapshot.geometryHash, persisted: true };
}

export async function listMfgSnapshots(modelId) {
  if (!globalThis.indexedDB) return [];
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("worldforge-mfg-versions", 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("snapshots")) database.createObjectStore("snapshots", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open MFG version storage."));
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("snapshots", "readonly");
      const request = transaction.objectStore("snapshots").getAll();
      request.onsuccess = () => resolve(request.result.filter(item => !modelId || item.modelId === modelId));
      request.onerror = () => reject(request.error || new Error("Could not read MFG snapshots."));
    });
  } finally { db.close(); }
}
