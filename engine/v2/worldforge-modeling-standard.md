# WorldForge Modeling Standard

This is the mandatory modeling playbook for the WorldForge reference modeler and any agent that generates or edits 3D assets. It is an engineering specification, not a claim that the current implementation already supports every method below.

## 1. Choose the reconstruction method honestly

| Available evidence | Required method | What may be claimed |
|---|---|---|
| One photograph | Segmentation + silhouette contour + shallow relief/extrusion; use explicit geometric priors only where justified | Photo-derived 2.5D shell. Hidden surfaces are inferred, not recovered. |
| 3+ overlapping views from different camera positions | Feature matching / Structure-from-Motion, then Multi-View Stereo and surface reconstruction | Multi-view reconstruction, with coverage and confidence limits. |
| Multiple orthographic/reference views with known scale | Cross-view landmark alignment, constrained profile/section reconstruction and symmetry | Constraint-based reconstruction; not photogrammetry unless camera poses and correspondences are solved. |
| Drawn contours / dimensions | Parametric or procedural construction with explicit dimensions | Authored geometry from stated constraints. |

Never fabricate unseen details and label them as photographically recovered. If evidence is insufficient, mark the area as inferred and preserve a confidence/coverage report.

## 2. Image preparation and segmentation

1. Preserve the untouched source image and record URL, author, license, dimensions and content hash.
2. Detect/crop the object and estimate background from border samples; remove only connected background regions.
3. Keep holes and disconnected components. Do not silently fill a real hole or discard small parts.
4. Preserve the original RGB texture. Decontaminate edge pixels to remove background colour fringes; do not replace all part colours with one average material.
5. Keep the original silhouette as the source of truth. Any contour cleanup must be conservative and measurable (area change, bounds change, component count and hole count before/after).
6. Provide manual correction when automatic segmentation confidence is low. A simple colour flood-fill is not semantic segmentation.

## 3. Geometry construction

- Build indexed, shared-vertex geometry. Avoid duplicate coincident vertices and internal voxel walls where they do not represent a real surface.
- Construct front surface, rear surface and side walls as one coherent shell where the source supports a solid object.
- Use mirrored rear UVs only when mirroring is the intended assumption; otherwise keep a separate inferred rear material/geometry.
- Fill the space between sides with real side-wall faces. A second flat sheet is not a volumetric model.
- Preserve apertures, slots, trigger guards, handles and negative spaces as through-holes when visible in the reference.
- Split disconnected local vertex fans where diagonal-only contacts would create non-manifold edges.
- Enforce vertex, cell and triangle budgets before allocating large arrays. Coarsen deterministically and preserve silhouette/holes, or fail with an explicit reason.

## 4. Smoothing, bevels and normals are different operations

1. **Contour smoothing:** removes pixel stair-steps from a segmentation mask. It must not materially shrink the silhouette, erase small features or close holes.
2. **Surface smoothing:** smooths actual vertex positions/relief only on surfaces that should be curved. Use edge-aware or feature-preserving filters; keep boundaries and hard-surface transitions fixed.
3. **Beveling:** adds actual geometry to selected hard edges. Apply only to edges that should be rounded, with a width bounded by local feature thickness and overlap prevention.
4. **Normal smoothing:** changes shading normals, not geometry. Use it only after topology and bevel decisions; keep sharp edges split/marked sharp.
5. **Remeshing:** is a topology-rebuild tool, not a universal polish button. Voxel remesh can remove intersections and create uniform topology but can destroy fine hard-surface features. Quad remesh is a retopology aid, not a guarantee of animation-ready topology.

Do not globally smooth a weapon, mechanical part or architectural edge. Do not claim a mesh is geometrically rounded merely because its shading looks smooth.

## 5. Materials and colour fidelity

- Keep distinct source-image colours and material regions. A unified mesh is acceptable only if UVs/material assignments preserve the original visual regions.
- Keep front/rear/side materials explicit. Sample side colour from the interior cut edge, not from anti-aliased background pixels.
- Validate UV bounds, orientation, texture alpha, material assignment and GLB round-trip.
- Do not simplify a multi-material object into a single flat colour to reduce mesh count.
- Record material/texture count and verify the rendered result under neutral lighting.

## 6. Topology and export gate

Audit the final triangle index buffer, not an intermediate mesh:
- Every undirected edge of a closed shell must have incidence exactly 2.
- Incidence 1 is a boundary edge; incidence greater than 2 is non-manifold.
- Reject degenerate triangles, invalid indices, NaN/Infinity coordinates and zero-area faces.
- Check connected components, intended holes, consistent face orientation and self-intersections where a suitable test exists.
- Verify the exported GLB parses and contains the expected mesh nodes, materials, textures, UVs and transforms.
- A successful export or a watertight shell does not prove visual resemblance.

## 7. Reference comparison and acceptance

For each model, produce:
- source image and attribution;
- front, rear, left, right, top and oblique renders;
- silhouette overlay against the source view;
- component/hole/colour-region counts;
- vertices, triangles, materials, textures and topology audit;
- explicit list of inferred or unobserved surfaces;
- GLB validation result and browser errors.

Compare silhouette, proportions, key landmarks, negative spaces, colour regions and edge character. If the source view is distorted by perspective, do not compare raw pixel widths without camera/scale correction. Visual inspection must use the actual exported asset in the target viewer, not a temporary source canvas.

## 8. Mandatory human visual acceptance gate

Technical checks, a successful GLB export, and a 14-view render do not establish that the asset resembles its references. For hard-surface game assets, the modeler exposes a separate user-controlled visual-acceptance action after the technical final audit and GLB round-trip pass. The reviewer must inspect front, rear, left, right, top, and oblique views against confirmed references, checking silhouette, proportions, landmarks, openings/negative spaces, and material regions. Record model ID, timestamp, and reviewed views. Any geometry change invalidates this approval. `accept_artifact` remains blocked until this evidence exists for the currently active model.

## 9. Multi-view reconstruction path

When there are enough photographs:
1. Require overlap and different camera positions; target at least three views covering each important surface.
2. Extract and match local features; geometrically verify correspondences.
3. Solve camera intrinsics/extrinsics and sparse structure (SfM).
4. Estimate dense depth/normal maps and fuse them (MVS).
5. Reconstruct a surface (e.g. Poisson or Delaunay), clean it, then retopologize/decimate according to use.
6. Preserve source photos and camera metadata; report weakly observed and occluded regions.

COLMAP is the preferred free/open-source reference implementation for this route. Do not try to run a full dense reconstruction on a low-memory mobile browser; use a desktop/headless worker or treat it as an optional offline job. The current browser-only single-photo path remains useful for low-cost props, but it is not a substitute.

## 10. Performance policy

- Use a deterministic working resolution and a documented triangle budget.
- Keep high-detail source geometry separate from runtime LODs.
- Use instancing for repeated scene assets; do not merge unrelated objects if doing so destroys materials, selection or culling.
- Measure actual frame time on the target device. Polygon count alone is not a performance measurement.
- Never lower quality arbitrarily. Profile first, then choose a controlled LOD/texture strategy.

## 11. Free technical references

- Blender Remeshing / Retopology: https://docs.blender.org/manual/en/4.5/modeling/meshes/retopology.html
- Blender Bevel Modifier: https://docs.blender.org/manual/en/5.4/modeling/modifiers/generate/bevel.html
- Blender Mesh Normals: https://docs.blender.org/manual/ru/latest/modeling/meshes/editing/mesh/normals.html
- COLMAP (SfM + MVS): https://colmap.github.io/
- COLMAP reconstruction tutorial and capture guidance: https://colmap.readthedocs.io/en/latest/tutorial.html

These references explain tool behavior and capture requirements. The modeler must implement and test the relevant operations rather than merely repeat the terminology.

## 12. Mandatory production SfM/MVS reconstruction pipeline

This section is binding implementation guidance. It supersedes any assumption that silhouette extrusion, mirrored backs, primitive fitting, or visual hulls are equivalent to photogrammetry.

### 11.1 Evidence intake and capture suitability

- Prefer a photo set of the same physical object and the same exact variant/configuration. Do not combine visually similar but mechanically different products, revisions, attachments, stocks, grips, or assemblies into one reconstruction.
- A set of unrelated catalogue images is not automatically a photogrammetry set. Verify that views depict the same object, consistent geometry, and compatible appearance before attempting feature matching.
- Require multiple camera positions with substantial overlap between neighboring views. As a practical capture target, aim for roughly 70–80% forward overlap and 60–70% side overlap where a controlled capture sequence is possible; these are capture targets, not universal hard thresholds. Include front, rear, left, right, top, bottom where accessible, plus oblique transitions.
- Prefer a complete orbit with consistent distance, focus, exposure, white balance, and focal length. Include additional close-up passes for small details, while retaining enough overlap to register them to the main pass.
- Record image dimensions, EXIF, focal length, camera model, timestamps, source URL, author, license, exact variant identity, and content hashes. Preserve original unmodified images.
- Reject or flag motion blur, severe compression, clipped highlights/shadows, inconsistent scale, strong perspective mismatch, moving parts, changing object configuration, occlusion, and insufficient overlap. Never silently treat a rejected photo as valid evidence.
- For reflective, glossy, transparent, textureless, or black surfaces, explicitly flag photogrammetry risk. Use diffuse stable lighting, avoid moving specular highlights, lock exposure/focus, and where appropriate use cross-polarized diffuse illumination or temporary removable matte scanning aids only when lawful and safe. Do not infer geometry from changing reflections.
- Do not use destructive preparation, permanent coatings, or modifications to a source object. Any scanning aid must be removable and must not damage the object.

### 11.2 Method selection and truthful fallback

- The primary multi-view reconstruction route is COLMAP SfM followed by dense MVS (COLMAP dense reconstruction and/or OpenMVS). WorldForge is the orchestrator, reviewer, and repair interface; it is not itself the SfM/MVS solver.
- Use feature extraction, descriptor matching, geometric verification, camera intrinsics/extrinsics estimation, incremental/global mapping as supported, and Bundle Adjustment. Retain sparse points, camera poses, calibration, registration statistics, and logs.
- Run dense stereo/depth estimation only after the sparse reconstruction passes registration and camera-geometry checks. Fuse depth maps into a dense point cloud, then reconstruct the surface, refine it, and texture it from registered source images.
- OpenMVS may be used for densification, mesh reconstruction, refinement, and texturing after a valid COLMAP export. Keep intermediate formats and logs so failures can be diagnosed and stages rerun independently.
- Visual Hull is only a silhouette-constrained approximation. It cannot recover hidden concavities or reliable surface texture. Orthographic multi-view fitting is constraint-based modeling, not SfM/MVS unless camera poses and correspondences are actually solved.
- If only one photograph exists, use the existing Single View route and label it 2.5D/photo-derived. If only unrelated multi-view references exist, use constrained manual/parametric reconstruction with explicit inferred regions. Never fabricate a photogrammetry success state.
- The user-facing status and export metadata must state the actual method, registered-view count, coverage, confidence/uncertainty, and unobserved/inferred regions.

### 11.3 SfM acceptance gate

Before dense reconstruction, require all of the following:
- A coherent registered camera component with enough distinct viewpoints to surround the surfaces being claimed as reconstructed.
- Plausible camera intrinsics and camera poses; no unexplained extreme focal estimates, camera flips, collapsed camera baselines, or implausible scale drift.
- Sufficient verified feature correspondences and triangulated points distributed over the object, not concentrated on the background.
- Reprojection error statistics and registered/unregistered image lists recorded in the report. Use robust outlier rejection and Bundle Adjustment.
- Background features must not dominate object geometry. Use masks/object regions where needed, but do not erase valid object features or holes.
- If registration is fragmented, camera poses are unstable, or points are sparse/clustered, stop and diagnose capture/matching. Do not continue to MVS and pretend the resulting volume is reliable.

### 11.4 MVS and surface reconstruction gate

- Generate depth maps only from registered, geometrically consistent views. Fuse only depth observations that agree within documented reprojection/depth consistency tolerances.
- Preserve per-point confidence/visibility where available. Filter isolated outliers conservatively; do not erase thin parts solely because they have low point density.
- Record dense point count, coverage, depth-map failures, fusion settings, and confidence distribution.
- Reconstruct a mesh using a documented method (e.g. Poisson or Delaunay/visibility-based reconstruction) appropriate to the data. Do not blindly close every hole: distinguish scan gaps from real apertures, slots, cavities, and open mechanical features.
- Preserve disconnected components when they are physically separate. Do not merge nearby but distinct components or bridge gaps simply to achieve a watertight result.
- Keep the high-resolution reconstruction as the source master. Generate cleaned, retopologized, and decimated derivatives separately; never overwrite the source master with a lossy runtime mesh.
- Texture from multiple registered photographs with view selection, seam handling, exposure/color consistency, UV validation, and source-image provenance. Preserve material boundaries and original colour regions.

### 11.5 Failure diagnosis and safe recovery

Every stage must be restartable from preserved intermediate data. A failure in a later stage must not require destroying successful earlier stages.

- **Images fail to register:** inspect same-object identity, overlap, blur, reflections, EXIF/intrinsics, masks, feature count and matching thresholds. Remove only demonstrably invalid images, then retry matching/mapping. Do not invent camera poses.
- **Multiple disconnected camera components:** identify whether the set contains unrelated objects/variants or insufficient overlap. Process legitimate capture components separately; do not arbitrarily align and fuse unrelated reconstructions.
- **Sparse cloud is warped or scale-drifting:** inspect camera calibration, focal estimates, baseline geometry, loop closures and Bundle Adjustment. Re-run SfM from preserved images; do not repair a fundamentally invalid cloud by smoothing.
- **Sparse reconstruction is valid but dense cloud is noisy:** adjust stereo consistency, image scale, depth limits and filtering; rerun only dense stereo/fusion. Keep the valid sparse solution.
- **Thin details disappear:** add/retain close-up views, reduce overly aggressive filtering, use local reconstruction settings, and compare against source views. Do not invent hidden thickness.
- **Mesh contains holes:** classify each hole against source silhouettes and depth visibility. Repair only confirmed scan defects; retain real negative spaces.
- **Mesh is non-manifold or self-intersecting:** isolate offending regions, repair locally or reconstruct those regions from the point cloud. Re-run full topology checks. Never hide the defect by disabling the validator.
- **Texture seams, colour shifts or missing materials:** re-run image selection/color correction/texture projection from original photographs; do not repaint or flatten the whole object as a shortcut.
- **Model is distorted or worse than the previous accepted model:** reject the candidate and restore the last accepted version. Do not overwrite the master or publish a failed candidate.

Each recovery report must distinguish proven cause from hypothesis, list the stage rerun, record changed parameters, and compare before/after metrics.

### 11.6 Immutable versioning and rollback

- Treat every reconstruction as a new candidate ID with its own source manifest, intermediate files, settings, logs, preview renders, GLB, and validation report.
- Keep original photographs and the last accepted model immutable. Never modify them in place during reconstruction or repair.
- Use staged outputs: source evidence -> SfM project -> dense cloud -> master mesh -> textured mesh -> optimized runtime GLB.
- A candidate may replace the accepted model only after all method-specific, geometry, material, export, and visual acceptance gates pass.
- Failed, interrupted, timed-out, or resource-exhausted jobs must leave the accepted model untouched. Mark the candidate failed/incomplete and allow resumption from the last valid checkpoint.
- Rollback means switching the active asset pointer/version to the last accepted candidate, not destructively rewriting or deleting source evidence.
- Never auto-publish from a push or background build. Require explicit acceptance/publish action after reviewing the actual exported candidate.

### 11.7 Required model report and visual QA

Every SfM/MVS candidate report must include:
- Source manifest: filenames/URLs, author/license, object-variant identity, image hashes, image dimensions and available camera metadata.
- Pipeline identity and exact COLMAP/OpenMVS versions, commands/settings, hardware/runtime limits, and stage durations.
- Per-image registration status, camera intrinsics/extrinsics, sparse point count, reprojection error summary, and camera coverage.
- Dense point count, depth-map coverage/failures, filtering/fusion settings, mesh reconstruction method, and uncertainty/weakly observed areas.
- Mesh vertex/triangle counts, connected components, boundary/non-manifold edges, self-intersection status where tested, real holes/apertures, UV/material/texture counts, and GLB round-trip result.
- Actual exported GLB views from front, rear, left, right, top, bottom and oblique angles, plus source-view overlays where correspondence is valid.
- A clear list of surfaces reconstructed from evidence versus inferred, occluded, or unobserved.
- Resource report: peak RAM, CPU/GPU availability, wall time, output size, and target-device viewing performance where measured.

A green syntax check, successful job exit, non-empty GLB, watertight mesh, or attractive single screenshot is not sufficient acceptance.

### 11.8 Runtime architecture and resource policy

- Do not execute full SfM/MVS inside the mobile browser or on the Redmi 12. The browser editor handles orchestration, progress, review, lightweight repairs, and viewing.
- Run reconstruction in a separate headless worker with explicit CPU/RAM/disk/time budgets. Prefer reproducible pinned tool versions and deterministic job manifests.
- GitHub Actions may run small bounded tests or lightweight jobs, but do not assume a hosted runner has a GPU or enough memory for large dense reconstruction. Detect available resources and fail with an explicit reason rather than silently switching to a weaker algorithm.
- Support resumable stages and cache reusable intermediate outputs. Avoid rerunning feature extraction or SfM when only texturing or runtime decimation failed.
- Keep authoring masters separate from optimized runtime assets. Generate LODs and texture variants only after master acceptance; measure actual target-device frame time and memory.
- If no suitable compute worker is available, preserve the queued job and source package. Do not substitute a shallow extrusion and label it a completed SfM/MVS result.

### 11.9 MP5 migration rule

- The currently accepted MP5 asset is the protected baseline. Do not replace, deform, recolor, or delete it as part of introducing SfM/MVS.
- Build a separate multi-view candidate only from a coherent set of images of the same MP5 variant. If a coherent set cannot be found, report that limitation and keep the existing accepted asset.
- Compare candidate proportions, silhouette, receiver, stock, grip, barrel, sights, magazine, openings, and material/color regions against the protected baseline and source views. Do not redesign or merge incompatible variants.
- Inspect the exported candidate from all principal and oblique views. The user must be able to rotate the actual GLB in the viewer before acceptance.
- Keep the existing asset active until the candidate demonstrably improves true volume and preserves recognizable shape, details, and colours. A technically successful photogrammetry run can still be visually rejected.


### 11.10 Independent MP5A3 rebuild candidate R2
- The first rebuild is isolated at `engine/v2/worldforge-mp5-rebuild.mjs` and `worldforge-mp5-rebuild.html`; it must not import the accepted preset module or old GLB.
- Current references identify the MP5A3 retractable-stock variant, but they are not one coherent orbit capture of one physical item. Therefore this first candidate is explicitly classified as constrained multi-reference parametric reconstruction, not SfM/MVS. Do not promote it as photogrammetry.
- Treat the current geometry as a first authoring pass, not final acceptance. Refine against the source views and validate each visible component and both sides. Mark internal/unobserved geometry as inferred.
- Build automation exports the candidate GLB and captures front/rear/left/right/top/bottom/oblique previews as a downloadable workflow artifact only. It must not overwrite the active asset or publish to Pages automatically.
- Before any acceptance, inspect the actual exported GLB (not only the in-memory scene), compare it against the source references and protected baseline, and check shape, colour, component separation, negative spaces, normals, topology and target-device performance.


## 12. Accepted environment material reference: natural lawn grass (2026-12-03)

The user accepted the grass treatment in the forest-stump statuette as a reusable environment baseline (overall scene rating 7/10; grass specifically praised). Reuse this grass language for future outdoor maps and dioramas; do not automatically copy the stump, soil disk, or its composition.

### Visual target
- Individual narrow blades with tapered tips, slight bends and non-uniform height.
- Natural variation across deep shadow green, medium leaf green and restrained sunlit yellow-green. Avoid a single flat green.
- Layered clumps with irregular spacing and density. Keep ground readable; do not make a uniform carpet or obvious repeated tufts.
- Blade silhouettes should overlap naturally at ground level and catch directional light. Avoid broad flat triangles, cubes, crossed-card forests, or noisy neon-green spikes.
- Blend the grass into the terrain with believable contact and local variation. Use sparse/short blades near hard edges and denser patches in suitable soil.
- Keep the accepted style as a material/vegetation reference, not as a requirement to reproduce the circular diorama base.

### Technical and QA requirements
- Use deterministic seeded placement so the same map and seed reproduce the same grass distribution.
- Batch compatible blades into a small number of meshes/instances; keep triangle and draw-call budgets appropriate for mobile.
- Vary blade height, width, bend, azimuth, and colour within controlled ranges. Avoid obvious repeated clumps and perfectly even spacing.
- Verify alpha, back-face visibility, normals and lighting at grazing angles. No missing patches caused by UV seams, alpha clipping, z-fighting or failed texture loads.
- The two texture holes reported by the user on the stump review are defects, even if automated image inspection did not detect them. Inspect all user-provided views and resolve visible holes before acceptance.
- For outdoor maps, first reproduce the accepted grass character on a small terrain patch, then scale it through instancing/biome masks. Do not claim the full map vegetation is accepted from a single close-up.
- Record blade count, mesh/instance count, triangles, material/texture count and target-device frame time.

## 13. Единая пользовательская среда моделей (2026-12-03)
- Все самостоятельные 3D-объекты должны открываться в единственном синем универсальном модельере `worldforge-reference.html`.
- Не создавать отдельные пользовательские страницы/просмотрщики для ручки, вилки, оружия, машин или других предметов.
- Универсальный модельер обязан поддерживать вращение, приближение, обзор референсов, импорт распространённых форматов моделей, экспорт и снимок текущего viewport.
- Картограф не является пользовательским модельером и не должен показываться пользователю как точка входа. Это внутренний инструмент ассистента для карт и размещения.
- Проверка модели проводится в универсальном модельере на фактической геометрии, а не в отдельном тестовом просмотрщике.
\n\n## 12. Dimensional fit for surface details\n\n- Every raised ring, rib, seam, collar, grip groove or trim feature must be dimensioned against the local host profile at its exact axial position.\n- For a circumferential detail, derive its radius from the measured/interpolated host radius; do not use a fixed guessed diameter across a tapered body.\n- A decorative torus must sit flush with or be intentionally recessed into the host surface. Reject visibly floating rings, oversized loops and detached detail layers.\n- Review the detail in front, side and oblique views at normal inspection scale. A detail that reads as a separate halo rather than a molded feature fails fit acceptance.\n- Keep the user's accepted asset unchanged when feedback is explicitly training-only; transfer the lesson to future assets rather than silently revising the accepted model.\n

## 14. Persistent learning and cross-object regression prevention (2026-12-04)

- Load `worldforge-learning-system.mjs` before authoring, reviewing or accepting a model. Its versioned rules and reference cases are mandatory constraints, not optional suggestions.
- The eight user-reviewed cases (key, stump, handle, SOLO sign, monitor, wheel, bottle and cat) are immutable training references. Do not edit or replace these source references when the user gives training-only feedback. Create separate candidates and transfer lessons.
- A user correction must become a structured feedback record with object, category, observed defect, expected result, severity and linked rule IDs. Persist it in the browser learning store and promote durable project-wide lessons into this standard and the knowledge base.
- Apply rules across object classes. Transparency learned from a monitor/wheel/cat defect applies to every opaque object; component-fit lessons apply to every joined assembly; scale lessons apply to every prop.
- Repeat of a known defect is a learning regression. Fix the generating method or shared pipeline, not only the individual candidate.
- Keep geometry, material, scale, preservation and semantic/reference checks separate. Multiple meshes are not automatically wrong; the issue is whether a component is physically attached/positioned as the design requires.
- Only enforce closed-shell topology where the component contract declares `expectedClosed` / `closedShell`; real openings and intentional open surfaces must remain open. Non-manifold geometry, invalid indices and non-finite coordinates remain blockers.
- Never infer hidden geometry or semantic correctness from pixels. Require actual GLB inspection and human reference review for anatomy, text orientation, holes, negative spaces and internal construction.
- A green structural gate is not artistic acceptance. The learning report must retain `requiresHumanReview=true` until semantic/reference review is recorded.
- The learning database is a persistent rule-and-feedback layer, not neural-network weight training. Do not claim model-weight updates unless a real training pipeline and evidence exist.


## 15. Visual opacity versus alpha-channel opacity

- `alpha=1` is not sufficient proof that a model looks opaque or uses the correct material class.
- Review metallic, roughness, environment intensity, shell thickness and geometry continuity under neutral lighting. Highly metallic/low-roughness PBR on an organic animal can read as glassy or translucent even when the alpha channel is fully opaque.
- For organic subjects, use material classes consistent with the requested subject and reference. Do not silently turn an ordinary animal into a polished metal statue.
- If a user reports a translucent appearance while alpha checks pass, preserve the report and investigate PBR/geometry appearance instead of dismissing it as a false report.


## 16. Protected legacy reference export policy

The key, glass tray, forest stump and SOLO sign GLBs are training/reference assets. Ordinary pushes to the modeler page must not regenerate or replace them. The legacy export workflow may produce diagnostic artifacts on source changes, but committing replacement GLBs requires a manual `workflow_dispatch` with `allow_reference_overwrite=true` after explicit review. The modeler UI itself is not an export trigger.

## 17. User-mandated MFG game-weapon production pipeline (2026-12-07)

**This section is a permanent user requirement for the blue WorldForge modeler.** The reference workflow is MFG, “Пайплайн создания оружия для игр в Blender”: https://render.ru/ru/MFG/post/24876. This is the required production order for game-ready hard-surface assets, especially weapons. It is not optional advice and must survive chat/session changes because it is stored in the repository.

### 17.1 Required ordered stages

The modeler must manage the asset through these distinct stages and preserve their outputs:

1. **Reference intake.** Collect and organize multiple photographs, drawings and (where useful) video views. Record source, license, variant identity, dimensions and provenance. Extract proportions, component boundaries, important details and uncertainty before authoring. Do not invent unseen details as observed facts.
2. **High-poly — blockout.** Establish all major components, overall proportions, dimensions and hierarchy first. Simple primitives may be used temporarily as editable blockout forms only; they are not an acceptable final asset, final detail, or substitute for authored geometry. Organize components/collections so groups can be isolated and edited. Do not spend time on tiny screws before the full silhouette and all major parts are correct.
3. **High-poly — primary forms.** Build the intended hard-surface forms using the appropriate combination of Subdivision, supporting edges/crease, Mirror, Solidify, Bevel and editable Boolean operations. Choose methods per component; do not force one technique onto every part. Maintain clean transitions, real thickness and controlled highlights.
4. **High-poly — detailing and edge treatment.** Work from a preserved copy/version of the approved blockout/master. Increase subdivision/bevel quality and add visible details. For complex forms only, remesh/sculpt smoothing may be used selectively (including masked Mesh Filter/Smooth-style operations); it is not a universal step. Remesh can explode polygon count, so inspect results and use careful Decimate/cleanup without damaging silhouette, shading or small features. Simpler parts should use controlled Bevel/Subdivision instead.
5. **Low-poly.** Return to the preserved original/blockout branch, create an optimized game mesh that follows the high-poly silhouette, and manually clean topology. Optimize Boolean/Subdivision-derived parts individually. Preserve smooth curvature where it affects silhouette; do not optimize by making the model visibly angular. Fix shading, mark hard edges, use Weighted Normal where appropriate, avoid problematic n-gons, and triangulate deterministically for export.
6. **UV unwrapping.** Mark seams from hard edges and hidden locations where appropriate; unwrap each component; orient and pack islands; control padding, texel density and overlaps deliberately. Symmetric overlaps are allowed only when intended and documented. Validate checker distortion, UV bounds, shell spacing and material/texture-set assignments. UV generation is not complete merely because UV coordinates exist.
7. **Baking.** Prepare correctly named high/low pairs and bake required maps (at minimum those supported/needed by the asset pipeline, such as Normal and AO; optionally World Space Normal, Position, Curvature and Thickness). Inspect cage/projection errors, skewing, gradients, seams and missed details. Fix the source and rebake; do not paint over a broken bake and call it passed.
8. **Texturing.** Author PBR texture sets with deliberate material separation (e.g. metal, polymer, rubber), roughness/metalness response, readable wear and markings. Use baked maps and ID/material masks where supported. Textures must explain the object's use and condition without obscuring its shape. Verify the result under neutral and contrasting light.
9. **Final render and game export.** Produce a clear presentation render, then export the optimized game-ready asset (GLB/runtime format supported by the project). Re-import the exported file and validate geometry, transforms, materials, textures and appearance in the actual blue modeler/runtime target.

### 17.2 Stage gates and version discipline

- The modeler must expose the current stage, stage status, inputs, outputs, blockers and next action. Never silently skip a stage.
- Preserve separate, recoverable high-poly master, detailed high-poly, low-poly, UV, bake and texture outputs. A destructive operation must not overwrite the last valid upstream version.
- Stage completion requires concrete evidence: actual mesh/asset data, maps, UV inspection, bake inspection, rendered views or export round-trip as appropriate. A text claim, placeholder thumbnail, metadata flag or successful unrelated test is not evidence.
- A stage may be marked **not implemented / blocked** if the editor genuinely lacks the required capability. The modeler must state the missing operation and keep the pipeline honest; it must not fake completion with a flat colour, primitive placeholder, or unrelated renderer.
- The user may direct the modeler to perform, repeat, revise or hold any stage. The modeler must follow that instruction while retaining dependencies and version history.
- Final acceptance requires the full applicable pipeline, actual exported asset inspection from multiple views, and game-target validation. A blockout, high-poly-only object, or attractive render is not a game-ready asset.
- Do not claim that WorldForge already implements all MFG/Blender features merely because this specification exists. Implementation status must be audited against the actual code and tests.

### 17.3 Required MFG workflow test — P90 first

The user explicitly selected P90 as the first end-to-end MFG pipeline test. Treat it only as a non-functional exterior game prop; do not model working internals or provide mechanical/manufacturing detail. Use the public product reference only for exterior silhouette and visible styling: https://fnamerica.com/products/rifles/fn-p90/.

The P90 task must exercise reference intake, ordered high-poly authoring, preservation of the approved master, low-poly creation from the preserved source, UV validation, bake inspection, PBR texturing, render, export and round-trip inspection. The current first P90 candidate is explicitly **IN_PROGRESS**: the high-poly exterior pass and initial UV0 generation exist, but final high-poly review, low-poly, validated UVs, baking, final PBR texturing and export acceptance are not complete. Do not publish or label it a finished game-ready asset until all gates have concrete evidence.

### 17.4 Precedence and removal of legacy creation blockers

This MFG workflow is the controlling production rule for hard-surface game props and supersedes any older generic planner instruction that blocks a creation request merely because the object is not already in a preset menu. For an object with an implemented authored specialist, a creation request must route to that specialist and the ordered production gates; it must not silently reopen a preset as if that were new work. Unknown objects without an authoring implementation may still be blocked, but the blocker must identify the missing capability and must not prevent supported specialists from creating a new candidate.

Temporary primitives are allowed only as editable blockout aids. The older prohibition on primitive assembly remains in force for final geometry: final authored forms must replace blockout placeholders. A missing stage must block final acceptance/export, not block the modeler from creating and inspecting an in-progress candidate. No documentation-only change counts as implementation evidence.



## 13. Mandatory autopilot state machine

The Workbench must behave as a stage-controlled production environment, not an unrestricted tool shelf.

- On model open, restore persisted Blockout and High Poly snapshots, model identity, reference confirmation, and valid stage evidence before exposing operations.
- Resolve the active stage as the first required stage without valid evidence. Only actions belonging to that stage may execute. The UI must disable later-stage actions, and the execution registry must reject the same calls even when invoked programmatically.
- The Production Agent must resume from the active stage, not replay completed stages. It must not reopen or replace an already active model while resuming.
- Geometry edits are permitted only during Blockout or High Poly. Any geometry change invalidates High Poly-derived evidence (Low Poly, topology, UV, bake, PBR, export, final audit, and visual review) and moves the active stage back to the earliest invalidated stage.
- A stage advances only after its operation returns verifiable evidence and the evidence is bound to the active model identity/revision. Text labels, planned operations, and optimistic status messages are not evidence.
- Unsupported operations are explicit hard blockers. The current atlas baker supports Base Color + ORM only; Normal and AO are not considered complete until real maps are generated, validated, and included in the evidence.
- The current stage and its blocker must be visible in the Workbench. Completion requires every required stage, a GLB round-trip, and user visual review of the exported model.
