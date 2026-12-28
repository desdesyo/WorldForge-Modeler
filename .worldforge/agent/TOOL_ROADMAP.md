# WorldForge internal tool roadmap (agent-only)

> Internal engineering control document. Do not surface this roadmap in the Modeler UI, end-user help, menus, project browser, or command palette. Root `AGENTS.md` makes it mandatory for coding agents. This is a work queue, not a claim that listed tools exist.

## Mission and acceptance rule

WorldForge must become a dependable command-driven 3D authoring workbench that an agent can operate without inventing missing capabilities or editing model files directly. Every listed tool must be a real executable operation, exposed through the typed command bridge, tested on a disposable fixture, and backed by observable evidence. A label, button, command template, mocked result, or documentation entry is not implementation.

**Next-task rule:** after reading this file, inspect the current code and choose the first item marked `NOT_IMPLEMENTED` or `PARTIAL` in priority order, unless the user's immediate request explicitly depends on another item. Never skip a blocker by pretending it exists.

## Required implementation order — do not move acceptance gates before implementation

For every assigned feature/model task, follow the sequence in root `AGENTS.md` and `docs/DEVELOPMENT_WORKFLOW_CLAUDE_PARITY.md`:

1. Define the requested outcome, constraints and acceptance criteria; inspect the exact current baseline and preserve open work.
2. Begin implementation immediately after the implementation-start gate. Do not require the full regression suite to pass before writing the feature.
3. If a typed operation is missing, implement that capability inside the existing command architecture first; do not bypass runtime command-only enforcement and do not end the task at a missing-capability report.
4. Build/run the first complete unit, then run relevant regression and isolated browser/geometry checks.
5. Inspect actual output against the request, repair root causes and repeat affected checks.
6. Accept/merge/publish only after the final acceptance gates and evidence pass.

The implementation-start gate and final acceptance gate are distinct. A baseline failure may be recorded and triaged, but it does not automatically prevent unrelated or corrective implementation. A regression failure blocks acceptance only where it is relevant to the changed behavior or exposes a real regression; compare against the baseline and document the distinction.

## Non-negotiable safety and workflow

- Universal project access: `PROJECT.OPEN_SHARED`, `PROJECT.SAVE`, `PROJECT.CHECKPOINT.RESTORE`, the bridge and automation support caller-selected shared project IDs; checkpoint identity must match the active project. Legacy `save_project`, `saveProject`, `openProject`, `deleteProject`, `importGLBBase64` and direct checkpoint restore are denied by the workspace facade. TEC-9 R4 is not a hardcoded exclusive target. Existing project versions are preserved by versioned saves; explicit per-project immutable flags are honored only when present. Tests use disposable fixtures.
- Model edits go through WorldForge commands/bridge; no hand-editing generated GLB/model buffers or checkpoint files.
- Runtime guard is fail-closed across every project: external agents can mutate only through `run_modeler_command` and the typed command bridge. Direct scene access, workspace mutators, raw mesh/primitive creation, transforms, modifiers, material changes and checkpoint rewrites are rejected with `WORLD_FORGE_COMMAND_ONLY`.
- Production shared-project opening, export and checkpoint recovery use typed `PROJECT.OPEN_SHARED`, `PROJECT.IMPORT_GLB`, `PROJECT.SAVE` and `PROJECT.CHECKPOINT.RESTORE` commands. The Playwright page-init flag is conditional on the dedicated fixture workflow and permits raw scene access only to construct disposable fixture geometry; production runner sessions never enable it.
- If a required operation has no typed command handler, implement the missing typed capability (schema, validation, handler, tests and isolated fixture) as part of the assigned engineering task, then continue through the bridge. Never bypass the guard with direct Babylon.js or untyped workspace mutation.
- Keep operations deterministic, typed, budgeted, cancellable, and reversible where practical.
- Preserve component identity, object transforms, materials, UVs, intended holes, sharp edges and disconnected parts unless the command explicitly documents a change.
- Never call surface refinement “voxel remesh”, “SDF remesh”, “quad remesh” or “decimation”.
- Each completed tool requires: implementation, command schema/validation, real output inspection, regression test, isolated browser fixture, PNG + JSON evidence, and same-commit verification.
- Do not add this roadmap to any user-facing Modeler UI.

## Current baseline (verified from repository source/docs at 2026-12-09)

| Capability | Status | Evidence / boundary |
|---|---|---|
| Typed persistent command database and bridge | IMPLEMENTED_BASELINE | `worldforge-command-database.mjs`, `WORLDFORGE_BRIDGE.md`; audit command coverage before extending |
| Runtime command-only guard | IMPLEMENTED_BASELINE | `worldforge-command-only-policy.mjs`; external workspace edits are accepted only through `run_modeler_command`; direct scene/mutator access and unrecognized write actions fail with `WORLD_FORGE_COMMAND_ONLY`; unit tests cover rejection and command routing |
| Solid-mesh BSP Boolean (union/subtract/intersect) | IMPLEMENTED_BASELINE | `worldforge-csg-remesh.mjs`; requires distinct closed two-manifold meshes; UV seams are not preserved |
| Uniform surface-refinement Remesh | IMPLEMENTED_LIMITED | Splits long edges and optionally smooths; does not collapse short edges, SDF-remesh or decimate |
| Binary Voxel Remesh | IMPLEMENTED | `GEOMETRY.VOXEL_REMESH`; deterministic 2×2×2 occupancy and exposed-voxel boundary extraction; closed manifold verified on isolated browser fixture; UV0 intentionally dropped |
| Material authoring and texture command | IMPLEMENTED_PARTIAL | worldforge-material-authoring.mjs provides procedural material presets, ORM/Normal texture generation, UV painting, layer/mask stack and IndexedDB material persistence; command bridge exposes UV-point painting. Full 3D projection workflow, broad brush/stamp system, seamless-texture validation and complete per-channel layer workflow remain incomplete |
| Inspect Render / PNG fixture | IMPLEMENTED_BASELINE | Five-command browser fixture captures a 360-ish render; expand coverage and evidence metadata |
| Geometry topology audit / repair | IMPLEMENTED_PARTIAL | worldforge-quality-gate.mjs, worldforge-mfg-topology.mjs and worldforge-unified-editing.mjs provide mesh inspection/repair foundations; full winding, shell thickness, boundary classification and safe repair coverage remain incomplete |
| MFG Low Poly simplification | IMPLEMENTED_LIMITED | Babylon Quadratic simplification exists in the ordered MFG workflow; it is not yet a general-purpose typed Decimate command with configurable seam/boundary/feature constraints and measured error |
| UV inspection | IMPLEMENTED_LIMITED | UV0 array/range/degenerate checks exist; island overlap, seam layout, packing and texel density are incomplete |
| MFG texture bake | IMPLEMENTED_LIMITED | Base Color + ORM exist; true tangent-space Normal and geometric AO baking are missing |
| Multi-view / reference workflows | IMPLEMENTED_PARTIAL | Reference workbench, calibrated reference alignment, contour reconstruction and visual-hull/constraint paths exist; no general provenance-aware Blueprint engine or full SfM/MVS worker is present |
| Project-scoped protection and separate fixture | PARTIAL | Universal project access is required; preserve versions and explicit per-project immutable flags. Remove hardcoded R4-only runner locks; keep isolated geometry fixtures and typed command-only enforcement |
| Sculpting brushes | IMPLEMENTED_PARTIAL | worldforge-unified-editing.mjs implements surface brush modes and a terrain height brush with geometry snapshots; typed stroke commands, full stroke lifecycle, symmetry/masks and integrated undo history are not exposed as a complete command tool |
| Terrain / continuous geometry | IMPLEMENTED_LIMITED | Terrain height-brush and solidify primitives exist; a general editable heightfield/volume authoring system, chunked terrain surfaces and cave/overhang workflow are not present |
| Natural asset generation | IMPLEMENTED_LIMITED | worldforge-natural-assets.mjs generates individual stones, grass, litter, tubes, patches and trails; a full scatter/distribution editor with editable rules and instancing is not present |
| Spatial assembly checks | IMPLEMENTED_PARTIAL | worldforge-spatial-system.mjs validates anchors, joints, bounds and triangle intersections; it is not a full Blueprint-driven Scene Assembler |
| Project and material persistence | IMPLEMENTED_PARTIAL | Project store and IndexedDB material/reference stores exist; a cross-editor versioned asset library with provenance, dependency graph and safe pinned updates is incomplete |
| MFG production workflow | IMPLEMENTED_PARTIAL | Blockout/High Poly snapshots, Low Poly generation, UV unwrap/inspection and bake/PBR gates exist; the complete stage chain and final evidence/visual-approval gates need end-to-end verification |

## Source specifications reviewed (deduplicated)

The following normative documents were checked against this repository's actual source and tests on 2026-12-09:

- [Modeler–Cartographer Unified Workshop TZ](https://github.com/desdesyo/CSS-Bot-Community/blob/main/docs/MODELER_CARTOGRAPHER_UNIFIED_WORKSHOP_TZ.md) — shared geometry/sculpting, terrain, materials, texture authoring, surface painting, natural environment, shared resource library, performance and export.
- [WorldForge Remaster TZ](https://github.com/desdesyo/CSS-Bot-Community/blob/main/docs/WORLDFORGE_REMASTER_TZ.md) — Blueprint source-of-truth, provenance/conflicts, specialized Model Author, artifact contracts, Scene Assembler, Runtime Adapter and layered QA.
- [WorldForge ULTIMATE TZ](https://github.com/desdesyo/CSS-Bot-Community/blob/main/docs/WORLDFORGE_ULTIMATE_TZ.md) — canonical mapping of the two programs into Remaster stages 0–6.
- [TEC-9 Modeler TZ](docs/WORLDFORGE_TEC9_MODELING_TZ.md) and [WorldForge Modeling Standard](../engine/v2/worldforge-modeling-standard.md) — world/viewmodel variants, pivots, hand-rig compatibility, topology/material fidelity, source provenance, truthful reconstruction methods and human visual acceptance.
- [Remaster progress log](https://github.com/desdesyo/CSS-Bot-Community/blob/main/docs/WORLDFORGE_REMASTER_PROGRESS.md) and [model rework tracker](https://github.com/desdesyo/CSS-Bot-Community/blob/main/docs/WORLDFORGE_MODEL_REWORK_TRACKER.md) — implementation evidence and remaining blockers.

These are separate source specifications: Remaster is the architecture/production pipeline; Unified Workshop is the shared technology program. ULTIMATE maps their requirements without merging the two specialized user interfaces. Do not create duplicate tasks for the same capability: extensions below are folded into existing roadmap entries where an equivalent task already exists.

### Requirement-to-implementation findings

- **Already present, but limited:** surface sculpting functions, terrain height brush, authored natural-asset geometry, procedural PBR presets, UV painting/layers, material persistence, bevel, live modifiers, MFG snapshots/Low Poly/UV workflow, spatial anchor/joint checks and reference tools.
- **Not equivalent to full requirements:** a brush helper is not a complete command-driven sculpting workflow; natural-asset generators are not a scatter editor; material presets are not a full texture workshop; spatial checks are not a Scene Assembler; GLB import/export checks are not a Runtime Adapter; a map-specific blueprint contract is not a general Blueprint engine.
- **No new duplicate entries:** full UV unwrap/packing, PBR painting/baking, topology/repair, visual QA, GLB round-trip, LOD profiling, asset library and reference alignment remain in their existing roadmap entries and receive expanded acceptance criteria below.

## Priority queue — required tools

### P0 — Complete core mesh operations

1. **Voxel Remesh — IMPLEMENTED**
   - Real volumetric voxelization and surface extraction (not edge splitting).
   - Controls: voxel size/adaptive resolution, preserve-volume option, smoothing, triangle budget.
   - Must preserve silhouette and intended holes within measurable tolerances; report lost small features.
   - Tests: intersecting shells, thin walls, holes, disconnected islands, scale extremes, budget abort.

2. **SDF Remesh — IMPLEMENTED**
   - Verified on disposable browser fixture at SHA `2c4b6f87`: 122 vertices, 240 triangles, 1,000 SDF samples, 12,000 distance tests, closed manifold, UV0 intentionally dropped; pageErrors empty. Uses signed-distance magnitude + scanline-parity sign + marching tetrahedra, separate from binary Voxel Remesh.
   - Controls: voxel resolution, narrow-band width, smoothing, offset, budget.
   - Validate sign consistency, watertightness where expected, feature loss, and deterministic output.
   - Do not alias this to Voxel Remesh.

3. **Decimate — IMPLEMENTED**
   - QEM edge-collapse with target ratio/count, boundary/UV seam/material seam/sharp-edge preservation controls, face-flip/link checks, interpolated UVs and measured collapse error. Verified isolated browser fixture: 12 → 6 triangles, 3 collapses, 5 vertices, closed manifold, UV0 preserved, no browser errors. Unit/regression suite passes.
   - Preserve boundaries, UV/material seams, sharp features and silhouette as configurable constraints.
   - Return before/after counts, measured error and skipped/protected meshes.
   - MFG's current simplifier does not satisfy this general command by itself.

4. **Quad Remesh / Retopology — IMPLEMENTED**
   - Dual Contouring + QEF: one cell vertex per active cell, quads around sign-changing grid edges, angle-thresholded feature planes and cell-size density control. Verified: 130 quads / 260 runtime triangles, quad ratio 1.0, 132 vertices, closed manifold, no browser errors. UV0 is intentionally not transferred.
   - Explicitly label unsupported cases; do not present triangulated refinement as quad retopology.
   - Add topology-flow diagnostics and exportable result.

### P1 — Essential editable mesh modeling

**Typed Authored Mesh Creation — IMPLEMENTED_LIMITED**
- `GEOMETRY.CREATE_MESH` accepts explicit finite vertex/index data, optional UV0 and RGBA vertex colors, PBR material and local transform; hard limits are 20,000 vertices and 40,000 triangles.
- Creation runs only inside the typed command-center handler and returns mesh identity/counts. Validation and regression coverage reject malformed buffers, out-of-range indices, invalid attributes/materials and budget overruns.
- Remaining blocker for authored assets: a generic reference-provenance record and stage-by-stage command plan/receipt runner. Do not treat mesh creation alone as a complete authoring pipeline.


5. **Bevel — IMPLEMENTED_LIMITED**
   - Shared-edge offset bevel with auto hard-feature selection (skips coplanar triangulation diagonals), explicit selected vertex-index edge pairs, 1–8 segments, profile bulge and overlap clamping. Face patches, segmented edge strips and vertex caps are welded and closed-manifold checked. Verified in isolated browser as a live modifier: 108 triangles at 3 segments, no page errors; 340/340 tests pass. Remaining limitation: UV0/material-submesh transfer is not implemented; source must be closed two-manifold.
6. **Extrude / Inset — IMPLEMENTED_LIMITED**
   - Typed EXTRUDE supports one or more selected triangles, averaged selected-region vertex normals, duplicated cap and boundary side walls. INSET computes parallel in-plane offsets for one selected triangle per command and clamps to 90% of its inradius. Both require closed two-manifold input and verify closed output. Verified in isolated browser: each operation produced 18 triangles / 11 vertices, no page errors; 343/343 tests pass. UV0 is not transferred; Inset is currently single-triangle only.
7. **Bridge Edge Loops — IMPLEMENTED**
   - Verified on disposable browser fixture at SHA `2c4b6f87`: boundary loops 6 and 8 vertices resampled to 8, 2 bridge segments, twist 1, 16 quads, 42 vertices / 80 triangles, closed manifold, no page errors. UV0 is not transferred.
8. **Weld / Merge by Distance — IMPLEMENTED**
   - Typed `GEOMETRY.WELD` uses spatial-hash neighbor search and deterministic union-find. UV/material seam preservation defaults on; removes/counts degenerate and duplicate faces; retains material submesh groups. Verified on disposable browser fixture at SHA `62eda51c`: 5 → 4 vertices, 4 triangles, 1 weld, closed manifold, UV buffer present, no page errors.
9. **Fill Holes / Cap — IMPLEMENTED_LIMITED**
   - Typed `GEOMETRY.FILL_HOLES` requires an explicitly selected detected boundary loop and uses planar ear clipping with scale-relative planarity tolerance. Non-planar and non-manifold sources fail without changing the source. Verified at SHA `62eda51c`: 4-vertex open boundary capped with 2 triangles; 0 remaining boundary loops; closed manifold; no page errors. Non-planar cap strategies remain future work.
10. **Separate / Join / Split Components — IMPLEMENTED_LIMITED**
    - Typed `GEOMETRY.SEPARATE` extracts index-connected components; `GEOMETRY.SPLIT` separates explicitly selected triangle faces and retains the remainder; `GEOMETRY.JOIN` merges an explicit mesh list or named group. UV0/normals/colors and material-group indices are carried where available; source meshes remain hidden and recoverable. Verified at SHA `e576a9fa`: isolated browser fixture produced 2 × 4-triangle components, a 1-face / 11-face split, and an 8-triangle join from two meshes; 356/356 regression tests pass, no page errors, R4 unchanged and main checkpoint untouched. Limitations: connectivity is by shared indices (not coincident unwelded vertices); Join currently requires identical parent and transforms; only triangle meshes are supported.
11. **Loop Cut / Edge Slide — NOT_IMPLEMENTED unless source audit proves otherwise**
    - Insert support loops and slide them with topology validation.
12. **Non-destructive modifier stack — IMPLEMENTED_PARTIAL**
    - A live stack already supports rounding, mirror, array, subdivision and region deformation with preview/apply/discard/reorder. Add missing solidify/weighted normals/Decimate integration; preserve UV/material submeshes for Bevel and other modifiers; persist modifier parameters in project data and prove deterministic reload, per-modifier disable and rollback.
13. **Undo / Redo and operation history — AUDIT_REQUIRED**
    - Transactional command history with before/after state, rollback on failure, redo invalidation after divergent edits.

### P1 — Geometry diagnostics and repair

14. **Full topology inspector — IMPLEMENTED_PARTIAL**
    - Extend to winding consistency, boundary-loop classification, shell thickness, connected components, duplicate/coincident vertices, self-intersections and per-component diagnostics.
15. **Normals tools — AUDIT_REQUIRED**
    - Recalculate outside/inside, unify winding, split/mark sharp edges, weighted normals; distinguish shading normals from geometry changes.
16. **Safe mesh repair — IMPLEMENTED_PARTIAL**
    - Repair only explicitly selected defects; preview diff and report removed/rebuilt faces; never silently destroy meaningful geometry.
17. **Collision / thickness / manifold validation — NOT_IMPLEMENTED as complete suite**
    - Thickness maps/minimum-thickness checks, collision proxy generation, watertight and self-intersection gates.

### P1 — UV and material production

18. **UV unwrap — IMPLEMENTED_LIMITED, not production-complete**
    - A six-chart triangle atlas exists. Add production seams, angle-based/conformal unwrap with editable charts, distortion metrics, overlap detection, packing, padding and texel-density controls; do not describe the current atlas as a full unwrap.
19. **UV pack / validation — IMPLEMENTED_PARTIAL**
    - Complete island-level overlap, padding, orientation, texel-density, multi-tile validation and deterministic packing; current UV0 range/degenerate checks are insufficient.
20. **PBR paint / texture layers — IMPLEMENTED_PARTIAL**
    - Layered Base Color, Roughness, Metallic, Normal and AO painting; brush masks, projection modes, decals, non-destructive layers.
21. **Bake suite — IMPLEMENTED_PARTIAL**
    - Real tangent-space Normal and geometric AO, plus Base Color, ORM, curvature and thickness where supported; cage/ray-distance controls and bake diagnostics.
22. **Material inspector — AUDIT_REQUIRED**
    - Validate real PBR material instances, texture dimensions/color space, channel packing, missing maps and render response under neutral lighting.

### P1 — Sculpting, terrain and production contracts

34. **Command-driven Sculpting — IMPLEMENTED_PARTIAL**
   - Existing applySurfaceBrush supports raise/lower/inflate/deflate/smooth/flatten and snapshots; applyTerrainHeightBrush edits heightfield-like surfaces. Add typed bridge commands and a full stroke lifecycle (begin/move/commit/cancel), pressure/strength/falloff, brush profiles, symmetry, masks, protected boundaries, deterministic interpolation, per-stroke undo/redo and topology-safe rollback. The agent must invoke it without UI-only/manual geometry edits.

35. **Terrain / continuous-volume authoring — IMPLEMENTED_LIMITED**
   - Build a real editable heightfield/terrain authoring subsystem with chunked continuous surfaces, local sculpting, slope/height constraints, cliffs, ravines and erosion-ready forms. Define a volumetric representation for caves/overhangs where required; preserve coordinate contracts and neighboring chunks. A height brush or a generated patch alone does not satisfy this task.

36. **Versioned author artifact contracts — NOT_IMPLEMENTED**
   - Define validated, versioned ModelAsset and MaterialAsset contracts (and compatible Terrain/Structure artifacts where the shared workflow needs them): source/provenance, units, coordinate frame, bounds, dimensions, pivot, orientation, collision metadata, material/texture dependencies, geometry metrics and QA status. Add adapters that preserve legacy projects and prove serialization round-trip.

37. **Blueprint-driven Scene Assembler — NOT_IMPLEMENTED**
   - Compose validated Terrain/Structure/Model/Material artifacts at exact Blueprint coordinates; validate anchors, joints, contacts, clearances, overlaps, collisions and seams; retain provenance and author/version IDs; rebuild only changed components and dependencies. Existing worldforge-spatial-system.mjs is a spatial validator, not a scene assembler.

38. **Babylon Runtime Adapter / RuntimePackage — NOT_IMPLEMENTED**
   - Convert the approved authoring coordinate frame to Babylon/runtime coordinates at one explicit boundary; package geometry, transforms, normals, UV, PBR textures/materials, collisions and dependencies without loss. Require deterministic export, import round-trip and compatibility smoke in the actual target runtime. Do not treat a GLB file or navigation JSON alone as a complete runtime package.

39. **MFG stage orchestration and acceptance gate — IMPLEMENTED_PARTIAL**
   - Enforce the complete ordered chain: reference intake → blockout → high-poly forms/detail → low-poly retopology/optimization → UV → bake → PBR → final multi-view render → GLB/runtime handoff. Each stage needs an independent immutable snapshot, evidence fingerprint, explicit blocker list, safe reopen/rollback and invalidation of downstream evidence after upstream geometry changes. Final technical acceptance and human visual approval remain separate gates.

### P2 — Reference reconstruction and asset workflow

23. **Image segmentation and contour editor — IMPLEMENTED_PARTIAL**
    - Improve multi-region masks, preserve holes/disconnected components, edge decontamination, confidence and editable corrections; current background segmentation is not general semantic segmentation.
24. **Multi-view reconstruction — IMPLEMENTED_PARTIAL**
    - True COLMAP SfM + dense MVS worker contract, camera calibration/poses, registration report, dense fusion, texture projection and resumable intermediate outputs; never call visual hull/SVG extrusion photogrammetry.
25. **Reference alignment / measurement — NOT_IMPLEMENTED as complete suite**
    - Calibrated scale, landmarks, orthographic planes, symmetry constraints and silhouette overlays.
26. **Asset library / dependency graph — NOT_IMPLEMENTED**
    - Preview, content hashes, provenance/license, versions, references/dependencies, safe replace and orphan detection.
27. **Rig / skin / animation validation — AUDIT_REQUIRED**
    - Bone hierarchy, weights, deform checks, animation clips and GLB round-trip. Support paired world-model/viewmodel variants from one geometry source, with separate scale/pivot/orientation/forward-up metadata, hand-rig attachment checks, animation compatibility and no hand clipping or offsets; do not claim runtime integration when only a GLB exists.

### P2 — Rendering, export, and automation

28. **Render/visual QA suite — IMPLEMENTED_PARTIAL**
    - Repeatable front/rear/left/right/top/bottom/oblique views, contact sheet, silhouette overlays, neutral material turntable and image-diff baselines.
29. **GLB validator and round-trip — IMPLEMENTED_PARTIAL**
    - Verify node hierarchy, transforms, indices, normals, UVs, materials, textures, animations, bounds and file integrity after re-import.
30. **LOD generator and performance profiler — IMPLEMENTED_PARTIAL**
    - Generate controlled LODs, report triangle/texture budgets, draw calls and measured frame time; profile target mobile device separately.
31. **Command planner / agent diagnostics — IMPLEMENTED_PARTIAL**
    - Expose available command capabilities, schema, preconditions, expected side effects, undo support, evidence requirements and explicit unsupported reasons to the agent.
32. **Task runner / resumable execution — IMPLEMENTED_PARTIAL**
    - Durable task states, leases, cancellation, retry policy, step evidence and safe recovery after reload.
33. **Project snapshots / version diff — AUDIT_REQUIRED**
    - Non-destructive snapshots, geometry/material diff, provenance and restore without touching protected masters.

### P2 — Natural environment authoring

40. **Natural environment scatter editor — IMPLEMENTED_LIMITED**
   - Reuse existing stone/grass/litter/vegetation/trail generators. Add seeded distribution rules, density/scale/rotation variation, slope/height/material masks, exclusion zones, clustering, instancing, manual placement/erase/paint correction and editable saved scatter layers. Report placement count, draw calls and memory; avoid repetitive identical instances.

## Mandatory test matrix for every geometry algorithm

- Basic success case and deterministic repeat.
- Invalid input, empty selection, non-finite coordinates and malformed indices.
- Open mesh, closed manifold, non-manifold mesh, duplicate vertices/faces.
- Thin features, narrow gaps, intentional holes and disconnected components.
- Multiple materials, UV seams, sharp edges and transformed/non-uniformly scaled meshes.
- Large input and memory/triangle budget exhaustion.
- Failure must leave source model and history unchanged.
- Browser fixture must run on a disposable generated model and identify it in JSON/PNG evidence.

## Definition of done

A capability moves to `IMPLEMENTED` only after:
1. Real algorithm and typed command are present.
2. Preconditions, parameters and errors are validated.
3. Tests cover success, edge cases, preservation and failure atomicity.
4. Isolated browser execution produces actual output geometry/material change.
5. JSON report and PNG are attached and identify the same fixture/model.
6. All verification refers to one commit SHA.
7. Documentation describes both supported behavior and known limitations.

## Reference-driven authoring plan — IMPLEMENTED_PARTIAL
- Typed commands: AUTHORING.PLAN.CREATE / INSPECT / STAGE.COMPLETE.
- A plan links 2–20 saved reference images to the active model; every image receives SHA-256, source URL/title where available, MIME/size, intended use and explicit license=unspecified when no license metadata exists.
- Ordered append-only stage receipts: references (explicit human confirmation) → blockout (geometry fingerprint) → primary forms (new fingerprint) → details/materials (new fingerprint) → technical review (live finite-position/index audit) → visual review (explicit human confirmation).
- Stage skipping/replay is rejected. Geometry fingerprints include mesh names, positions, indices and world transforms. Geometry/material edits after technical review invalidate technical and visual approval.
- Verified implementation is not yet a complete production reference reconstruction system: automatic license/EXIF, calibrated image planes/landmarks, camera and scale registration, segmentation, SfM/MVS, self-intersection/manifold/thickness/UV/PBR/bake/runtime gates, and visual similarity scoring remain open.
- Next acceptance: full six-stage command execution on a disposable browser fixture with two saved reference records, same-SHA PNG/JSON evidence and no page errors.

## Immediate next work item

**Reference-driven asset reconstruction and visual evidence.** The generic command-driven plan is implemented at SHA `6cc75911`: two saved reference records with SHA-256 provenance, six ordered stage receipts, geometry fingerprints for Blockout / Primary Forms / Details, a live finite-position/index audit, explicit browser confirmations for reference review and visual acceptance, and invalidation of technical/visual approvals after later edits. Same-SHA verification: 380/380 regression tests, full six-stage browser fixture on a disposable model, `pageErrors: []`, and successful GitHub Pages deployment. Artifact: [worldforge-geometry-fixture](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48359204813/artifacts/16311893368).

**Next:** complete calibrated reference alignment and visual evidence (reference planes, landmarks, measured dimensions, multi-view silhouette comparison), then use the command plan to author the hunting knife. Do not mark the pipeline production-complete: the current technical audit is intentionally limited to finite vertex positions and valid triangle indices; it does not yet validate manifoldness, self-intersections, UV/PBR/bakes, collision, runtime round-trip, or artistic similarity.


## Stable scene graph and structural transactions — 2026-12-27

- Added worldforge-scene-document.mjs: versioned per-model scene document, stable object/component/dependency IDs, parent-cycle and dependency-cycle validation, exact mesh references, and strict ownership consistency.
- Typed command API: SCENE.INSPECT, object create/rename/reparent/transform/delete, component attach/detach, dependency add/remove, transaction begin/commit/rollback, Undo and Redo.
- The blue Modeler applies the scene document to real Babylon TransformNodes. Existing authored meshes can be attached by exact mesh name; no geometry is generated, copied or replaced.
- Scene transactions group multiple structural edits into one undo step. Failed/invalid edits do not mutate the committed document. Undo/Redo history is bounded and persisted in project checkpoint metadata.
- Browser fixture coverage includes real mesh parenting, parent transform propagation, Undo/Redo, component detach, empty-object deletion and transaction rollback.
- Scope boundary: this history currently covers scene structure and object transforms only. It does NOT claim heterogeneous geometry-buffer Undo/Redo; the broader undo-redo roadmap item remains AUDIT_REQUIRED.


## Bevel UV0 and material-submesh transfer — 2026-12-27

- Bevel now accepts the source UV0 buffer and one material index per source triangle.
- Face inset patches receive barycentrically interpolated UVs. Bevel strips interpolate UVs between the two adjacent source faces. Vertex caps receive a center UV averaged from their boundary ring.
- Source face material slots are preserved. Generated strips inherit the first adjacent face slot; caps use the dominant incident slot (stable lowest-index tie break). Optional GEOMETRY.BEVEL bevelMaterialIndex overrides generated bevel/cap slots.
- The live modifier stack reads Babylon source SubMeshes, rebuilds preview SubMeshes and writes the same groups when Apply bakes the modifier. Mirror, Array and Loop Subdivision carry face-material arrays forward.
- UV seam limitation: output remains position-welded to preserve closed indexed topology. If one position requires different UV values, bevel rejects the operation explicitly rather than silently damaging the seam. Split-vertex UV seam support remains open.
- Browser fixture adds UV0 to the disposable cube, assigns a 3-slot MultiMaterial, runs typed GEOMETRY.BEVEL with bevelMaterialIndex=2 and verifies UV0 length plus material slots 0/1/2 in the live preview.
