# WorldForge geometry command backends

Command database version: 1.7.0

## Viewport component editing

- `VERTEX`: click to select vertices; the blue toolbar exposes Move, Scale, and Rotate. The typed `GEOMETRY.COMPONENT_TRANSFORM` operation works on explicit vertex indices and preserves the source mesh, triangle topology, UV0, and vertex colors when present.
- `EDGE`: click an edge; the toolbar exposes non-destructive Bevel and Edge Slide. Bevel creates a live modifier-stack operation using the selected edge pairs; Edge Slide follows the selected edge loop and creates a separate result mesh.
- `FACE`: click triangle faces; Inset and Extrude commands use explicit face indices. Shift-click adds/toggles components within the active mode and mesh.
- All operations remain subject to the active MFG Blockout/High Poly stage gate. Source meshes are retained for recovery; no operation silently rewrites a saved project checkpoint.


## GEOMETRY.BOOLEAN

Uses the in-repository BSP CSG kernel in engine/v2/worldforge-csg-remesh.mjs.

Example:

```json
{"op":"GEOMETRY.BOOLEAN","target":"body-shell","tool":"cutout-volume","operation":"subtract"}
```

- Operations: `union`, `subtract` (Difference), `intersect` (Intersection).
- Requires two distinct, closed two-manifold indexed triangle meshes; the typed command handler validates topology before invoking the BSP kernel.
- Each operation is non-destructive: the result is a separate mesh, and both source meshes remain in the scene but are hidden for inspection/recovery.
- Inputs are transformed into the active model root's local coordinate frame before CSG. Output inherits the target material and is placed in the same root-local frame.
- Both inputs must be distinct, closed two-manifold triangle meshes with finite positions and valid indices.
- Inputs are transformed into the active model's local coordinate frame before CSG.
- The result is a separate mesh. Original input meshes are retained but hidden so the Boolean result can be inspected.
- Output receives a planar XZ UV projection; source UV seams are not preserved by the CSG reconstruction.
- The operation has a configurable triangle budget (maxTriangles, default 250,000).

This is a solid-mesh BSP Boolean implementation. It is not a surface-only intersection tool and intentionally rejects open/non-manifold input.

## GEOMETRY.REMESH

Uses uniform surface refinement in buildUniformRemeshGeometry.

Example:

```json
{"op":"GEOMETRY.REMESH","target":"receiver-shell","targetEdgeLength":0.08,"iterations":3,"smoothing":0.12}
```

- Splits shared edges consistently where edge length exceeds the requested target.
- Interpolates UV0 at inserted vertices.
- Optional Laplacian relaxation is controlled by smoothing (0–0.5).
- Iterations are limited to 1–6 and output is guarded by a triangle budget.
- Source mesh is retained but hidden; the remeshed result is a separate mesh.

**Scope:** this backend is a refinement-based uniform surface remesher. It increases local tessellation where edges are too long; it does not currently collapse short edges, decimate polygons, or perform a voxel/SDF remesh. Use the term “uniform surface refinement remesh” when describing its current behavior.


## GEOMETRY.SDF_REMESH

Uses a sampled signed distance field and marching-tetrahedra zero-isosurface extraction. This is a separate algorithm from binary Voxel Remesh.

```json
{"op":"GEOMETRY.SDF_REMESH","target":"closed-solid","cellSize":0.05,"bandWidth":4,"maxSamples":250000,"maxTriangles":250000}
```

- Requires a closed two-manifold indexed triangle mesh; open/non-manifold input is rejected.
- Distance magnitude is the nearest point-to-triangle distance; sign is determined by closed-solid scanline parity.
- The narrow band is clamped by `bandWidth × cellSize`; `maxSamples`, `maxDistanceTests`, `maxRayTests` and `maxTriangles` bound work and output.
- Marching tetrahedra extracts a zero isosurface with shared edge vertices; output is smoother than binary voxel boundary extraction but remains resolution-dependent.
- Creates a separate result and hides (does not delete) the source. UV0 is not preserved; source material and transform are inherited.
- This command must not be reported as Voxel Remesh or the reverse.




## GEOMETRY.BRIDGE_LOOPS

```json
{"op":"GEOMETRY.BRIDGE_LOOPS","target":"two-open-loops","segments":2,"twist":1}
```

- Automatically detects exactly two simple directed boundary loops; optional `loopA` and `loopB` identify them by vertex-index sets.
- Unequal loops are resampled to a common count by splitting boundary edges and re-tessellating adjacent source triangles.
- Correspondence is aligned by minimum paired-vertex distance; `twist` applies an additional integer vertex offset.
- `segments` creates intermediate bridge rings (1–16).
- Result must be closed-manifold. UV0 is not transferred; source is retained and hidden.

## GEOMETRY.EXTRUDE

```json
{"op":"GEOMETRY.EXTRUDE","target":"closed-solid","faceIndices":[0],"distance":0.1}
```

- `faceIndices` are zero-based triangle indices from the target mesh.
- Supports one or more selected faces, including connected regions; each selected region gets duplicated cap vertices and side walls along its boundary.
- Vertices move along averaged normals from selected faces. Positive and negative distances are supported.
- Requires a closed two-manifold source and verifies the result is closed-manifold. UV0 is not transferred; source material is inherited.
- Source is retained and hidden; a separate result mesh is created.

## GEOMETRY.INSET

```json
{"op":"GEOMETRY.INSET","target":"closed-solid","faceIndices":[0,1,4],"width":0.05,"clampOverlap":true}
```

- Accepts one or more triangle face indices in a single typed command.
- Uses individual-face inset semantics: every selected triangle receives its own inset cap and side walls; adjacent selected faces keep separate inset rings.
- Computes parallel in-plane edge offsets and their intersections to form a uniform inset per selected face.
- `clampOverlap` clamps each face independently to 90% of its inradius; when false, any face exceeding its safe width rejects the entire operation.
- Requires a closed two-manifold source and verifies the result remains closed-manifold. UV0 is not transferred.
- The source mesh is retained and hidden; a separate result mesh is created.

## GEOMETRY.COMPONENT_TRANSFORM

```json
{"op":"GEOMETRY.COMPONENT_TRANSFORM","target":"editable-mesh","vertexIndices":[2,5,8],"mode":"translate","vector":{"x":0.1,"y":0,"z":0}}
```

- Accepts explicit zero-based vertex indices from one target mesh.
- `mode` is `translate`, `scale`, or `rotate`; vector values are local-space units, scale factors, or rotation degrees around X/Y/Z.
- Scale and rotation use the selected vertices' centroid as the default pivot; an explicit `pivot` overrides it.
- Preserves vertex count and triangle indices. Invalid, duplicate, or out-of-range indices and non-finite transforms are rejected.
- Preserves UV0 and vertex colors when present because vertex and triangle topology is unchanged. The source mesh is retained and hidden; a separate result mesh is created.

## GEOMETRY.BEVEL

```json
{"op":"GEOMETRY.BEVEL","target":"closed-solid","width":0.02,"segments":3,"profile":0.5,"clampOverlap":true,"angleThresholdDeg":1}
```

- By default selects non-coplanar feature edges using `angleThresholdDeg` (1° by default), skipping coplanar triangulation diagonals; or accepts an explicit `selectedEdges` array of vertex-index pairs.
- Both incident faces use one shared clamped edge width; overlap clamping is enabled by default.
- `segments` accepts 1–8; `profile` controls the convex strip bulge.
- Face inset patches, segmented edge strips and explicit vertex-cap boundary loops are welded and checked for closed-manifold topology.
- Requires a closed two-manifold source. UV0 and material-submesh transfer are not implemented. The source must be a closed two-manifold. The operation runs as a live, non-destructive modifier; apply or discard the stack separately.

## GEOMETRY.DECIMATE

Uses quadric-error-metric edge collapse to reduce triangle count.

```json
{"op":"GEOMETRY.DECIMATE","target":"receiver-shell","targetRatio":0.5,"preserveBoundaries":true,"preserveUVSeams":true,"preserveMaterialSeams":true,"preserveSharpEdges":false}
```

- Choose either `targetRatio` (0.05–0.95) or `targetTriangles`.
- Boundary vertices, UV-seam boundaries and material-seam edges can be locked; sharp-edge preservation is optional with `sharpAngleDeg`.
- Uses link-condition and face-flip checks before each collapse; interpolates UVs along the collapsed edge and groups output faces by material index.
- Reports achieved triangle count, collapse count, target status, maximum accumulated collapse error and preservation settings.
- Creates a separate result and hides the source. If no legal collapse exists under the chosen constraints, the command fails without hiding the source.
- Open boundaries are retained when `preserveBoundaries` is enabled. Non-manifold edges are rejected.


## GEOMETRY.QUAD_REMESH

Uses dual contouring with a quadratic error function (QEF): one output vertex per active grid cell and one quad around each sign-changing grid edge. Quads are triangulated only for Babylon.js runtime rendering; `quadFaces` and `quadCount` retain the actual quad topology.

```json
{"op":"GEOMETRY.QUAD_REMESH","target":"closed-solid","cellSize":0.05,"bandWidth":4,"preserveSharpFeatures":true,"featureAngleDeg":45}
```

- Requires a closed two-manifold indexed triangle source.
- `cellSize` controls output density; signed-distance field sampling is bounded by `maxSamples`, `maxDistanceTests` and `maxRayTests`.
- QEF placement uses local surface normals; feature preservation is configurable with `preserveSharpFeatures` and `featureAngleDeg`.
- Every quad is stored in `quadFaces` and emitted as two triangles for Babylon. A 1.0 quad ratio means every output triangle belongs to a quad.
- UV0 is not transferred; source material and transform are inherited. Source is retained and hidden.
- The result is not a simple triangle refinement or a rename of either Remesh algorithm.

## Eight-command isolated browser fixture

Workflow: .github/workflows/worldforge-geometry-fixture.yml

The fixture imports a generated GLB test model with overlapping closed cubes and a separate remesh mesh, then runs:

1. GEOMETRY.BOOLEAN (union; closed-manifold output and source preservation required)
2. GEOMETRY.BOOLEAN (subtract / Difference; closed-manifold output and source preservation required)
3. GEOMETRY.BOOLEAN (intersect / Intersection; closed-manifold output and source preservation required)
4. GEOMETRY.REMESH (triangle count and vertex growth checked)
5. MATERIAL.TEXTURE (Albedo brush)
6. INSPECT.RENDER (PNG signature and byte length checked)

The fixture switches away from R4 in memory, does not export or checkpoint the test model, and does not write any model files to MAIN. The workflow uploads summary.json and render.png as a 14-day artifact.

## Universal project bridge and safety boundary

- `PROJECT.OPEN_SHARED` opens any valid ID from the shared project registry as an editable working copy; the built-in `open_model` allowlist remains a separate specialist-model API.
- `PROJECT.IMPORT_GLB` imports a base64 GLB into the active session through typed validation; the command validates payload size, name and optional project identity.
- `PROJECT.SAVE` exports the active project's GLB, MFG checkpoint and metadata as a typed result. The GitHub runner writes only under the selected project's directory and appends a version.
- `PROJECT.CHECKPOINT.RESTORE` validates schema version and exact active `modelId` before restoring the saved MFG state.
- Production runner sessions do not enable `__WORLDFORGE_TEST_FIXTURE__`. That flag is conditionally enabled only by the isolated geometry fixture workflow for disposable scene construction.
- Legacy workspace save/open/delete/import and direct checkpoint restore methods are blocked by the command-only facade; use typed commands instead.
- TEC-9 reference-copy and opaque-material checks remain optional specialist behavior and do not constrain other shared projects.
\n\n## GEOMETRY.INSET — Individual and connected Region modes\n\n`GEOMETRY.INSET` accepts `mode: "individual"` (default) or `mode: "region"`. Individual mode offsets each selected triangle separately. Region mode creates one shared inset boundary and one triangulated cap for a single connected, hole-free, coplanar selected region. It rejects curved, disconnected, branched, or holed regions rather than silently approximating them. `clampOverlap` binary-searches the largest valid inward offset when enabled. The source mesh is preserved and hidden; a separate result mesh is created. UV0 is not preserved.\n\nExample: `{"op":"GEOMETRY.INSET","target":"mesh_A","faceIndices":[0,1],"mode":"region","width":0.05,"clampOverlap":true}`.\n