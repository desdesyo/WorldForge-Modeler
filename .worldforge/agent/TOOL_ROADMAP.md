# WorldForge internal tool roadmap (agent-only)

> Internal engineering control document. Do not surface this roadmap in the Modeler UI, end-user help, menus, project browser, or command palette. Root `AGENTS.md` makes it mandatory for coding agents. This is a work queue, not a claim that listed tools exist.

## Mission and acceptance rule

WorldForge must become a dependable command-driven 3D authoring workbench that an agent can operate without inventing missing capabilities or editing model files directly. Every listed tool must be a real executable operation, exposed through the typed command bridge, tested on a disposable fixture, and backed by observable evidence. A label, button, command template, mocked result, or documentation entry is not implementation.

**Next-task rule:** after reading this file, inspect the current code and choose the first item marked `NOT_IMPLEMENTED` or `PARTIAL` in priority order, unless the user's immediate request explicitly depends on another item. Never skip a blocker by pretending it exists.

## Non-negotiable safety and workflow

- TEC-9 R4 and all accepted reference versions/assets remain untouched. Tests use disposable fixture models only.
- Model edits go through WorldForge commands/bridge; no hand-editing generated GLB/model buffers or checkpoint files.
- Keep operations deterministic, typed, budgeted, cancellable, and reversible where practical.
- Preserve component identity, object transforms, materials, UVs, intended holes, sharp edges and disconnected parts unless the command explicitly documents a change.
- Never call surface refinement “voxel remesh”, “SDF remesh”, “quad remesh” or “decimation”.
- Each completed tool requires: implementation, command schema/validation, real output inspection, regression test, isolated browser fixture, PNG + JSON evidence, and same-commit verification.
- Do not add this roadmap to any user-facing Modeler UI.

## Current baseline (verified from repository source/docs at 2026-12-09)

| Capability | Status | Evidence / boundary |
|---|---|---|
| Typed persistent command database and bridge | IMPLEMENTED_BASELINE | `worldforge-command-database.mjs`, `WORLDFORGE_BRIDGE.md`; audit command coverage before extending |
| Solid-mesh BSP Boolean (union/subtract/intersect) | IMPLEMENTED_BASELINE | `worldforge-csg-remesh.mjs`; requires distinct closed two-manifold meshes; UV seams are not preserved |
| Uniform surface-refinement Remesh | IMPLEMENTED_LIMITED | Splits long edges and optionally smooths; does not collapse short edges, voxelize, SDF-remesh or decimate |
| Material texture command fixture | IMPLEMENTED_BASELINE | Isolated fixture currently applies an Albedo brush; broader painting/baking remains incomplete |
| Inspect Render / PNG fixture | IMPLEMENTED_BASELINE | Four-command browser fixture captures a 360-ish render; expand coverage and evidence metadata |
| Geometry topology audit / repair | IMPLEMENTED_PARTIAL | Existing auditor checks manifold/boundary/degenerate/duplicate faces and optional self-intersections; repair coverage is limited and must be audited |
| MFG Low Poly simplification | IMPLEMENTED_LIMITED | Babylon Quadratic simplification exists in MFG workflow; not yet a general-purpose Decimate command |
| UV inspection | IMPLEMENTED_LIMITED | UV0 array/range/degenerate checks exist; island overlap, seam layout, packing and texel density are incomplete |
| MFG texture bake | IMPLEMENTED_LIMITED | Base Color + ORM exist; true tangent-space Normal and geometric AO baking are missing |
| Multi-view / reference workflows | IMPLEMENTED_PARTIAL | Reference workbench and visual-hull/constraint paths exist; these are not full SfM/MVS |
| R4 protection and separate fixture | IMPLEMENTED_BASELINE | Existing policy and isolated geometry fixture; retain and strengthen |

## Priority queue — required tools

### P0 — Complete core mesh operations

1. **Voxel Remesh — NOT_IMPLEMENTED**
   - Real volumetric voxelization and surface extraction (not edge splitting).
   - Controls: voxel size/adaptive resolution, preserve-volume option, smoothing, triangle budget.
   - Must preserve silhouette and intended holes within measurable tolerances; report lost small features.
   - Tests: intersecting shells, thin walls, holes, disconnected islands, scale extremes, budget abort.

2. **SDF Remesh — NOT_IMPLEMENTED**
   - Signed-distance-field construction and isosurface extraction, separate from voxel surface remesh.
   - Controls: voxel resolution, narrow-band width, smoothing, offset, budget.
   - Validate sign consistency, watertightness where expected, feature loss, and deterministic output.
   - Do not alias this to Voxel Remesh.

3. **Decimate — NOT_IMPLEMENTED as a general Modeler command**
   - Real edge-collapse / quadric-error simplification with target triangle count or ratio.
   - Preserve boundaries, UV/material seams, sharp features and silhouette as configurable constraints.
   - Return before/after counts, measured error and skipped/protected meshes.
   - MFG's current simplifier does not satisfy this general command by itself.

4. **Quad Remesh / Retopology — NOT_IMPLEMENTED**
   - Produce a controllable quad-dominant surface with target density and feature guides.
   - Explicitly label unsupported cases; do not present triangulated refinement as quad retopology.
   - Add topology-flow diagnostics and exportable result.

### P1 — Essential editable mesh modeling

5. **Bevel — AUDIT_REQUIRED**
   - Actual edge geometry bevel with width/segments/profile, clamp-overlap and preserve-sharp controls.
6. **Extrude / Inset — AUDIT_REQUIRED**
   - Face/region extrusion and inset with normals, offset, boundary and self-intersection handling.
7. **Bridge Edge Loops — NOT_IMPLEMENTED unless source audit proves otherwise**
   - Pair compatible boundary loops, resample correspondence, bridge with segment/twist controls.
8. **Weld / Merge by Distance — AUDIT_REQUIRED**
   - Tolerance-based vertex welding with UV/material seam preservation controls.
9. **Fill Holes / Cap — AUDIT_REQUIRED**
   - Boundary-loop detection, planar/non-planar cap strategy, explicit selection and no silent hole filling.
10. **Separate / Join / Split Components — AUDIT_REQUIRED**
    - By loose parts, selected faces, material, or connected component; preserve transforms and assignments.
11. **Loop Cut / Edge Slide — NOT_IMPLEMENTED unless source audit proves otherwise**
    - Insert support loops and slide them with topology validation.
12. **Non-destructive modifier stack — NOT_IMPLEMENTED**
    - Ordered, editable modifiers (bevel, mirror, array, solidify, weighted normals, subdivision, decimate); deterministic apply/reorder/disable and serialized parameters.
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

18. **UV unwrap — NOT_IMPLEMENTED as a full production tool**
    - Seams, angle-based/conformal unwrap, islands, overlap detection, packing, padding and texel-density controls.
19. **UV pack / validation — IMPLEMENTED_PARTIAL**
    - Complete island overlap, padding, orientation, texel-density and multi-tile validation.
20. **PBR paint / texture layers — IMPLEMENTED_PARTIAL**
    - Layered Base Color, Roughness, Metallic, Normal and AO painting; brush masks, projection modes, decals, non-destructive layers.
21. **Bake suite — IMPLEMENTED_PARTIAL**
    - Real tangent-space Normal and geometric AO, plus Base Color, ORM, curvature and thickness where supported; cage/ray-distance controls and bake diagnostics.
22. **Material inspector — AUDIT_REQUIRED**
    - Validate real PBR material instances, texture dimensions/color space, channel packing, missing maps and render response under neutral lighting.

### P2 — Reference reconstruction and asset workflow

23. **Image segmentation and contour editor — IMPLEMENTED_PARTIAL**
    - Improve multi-region masks, holes/components preservation, edge decontamination, confidence and editable corrections.
24. **Multi-view reconstruction — IMPLEMENTED_PARTIAL**
    - True COLMAP SfM + dense MVS worker contract, camera calibration/poses, registration report, dense fusion, texture projection; never call visual hull/SVG extrusion photogrammetry.
25. **Reference alignment / measurement — NOT_IMPLEMENTED as complete suite**
    - Calibrated scale, landmarks, orthographic planes, symmetry constraints and silhouette overlays.
26. **Asset library / dependency graph — NOT_IMPLEMENTED**
    - Preview, content hashes, provenance/license, versions, references/dependencies, safe replace and orphan detection.
27. **Rig / skin / animation validation — AUDIT_REQUIRED**
    - Bone hierarchy, weights, deform checks, animation clips and GLB round-trip for skeletal assets.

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

## Immediate next work item

**Implement Voxel Remesh as a distinct algorithm and command** on the isolated geometry fixture. Do not modify R4, do not rename the current surface-refinement Remesh, and do not begin SDF/Decimate until Voxel Remesh has passing algorithm tests and browser evidence.
