# WorldForge Authoring Pipeline

WorldForge is the Babylon.js authoring workbench for importing real assets, building terrain, authoring PBR materials, scattering vegetation and exporting repeatable scene recipes.

## Available authoring tools

- Import authored GLB/glTF assets, including meshes, skeletons and animation groups.
- Require provenance metadata (author, source URL and license) for registered imported assets.
- Build a heightfield from a grayscale heightmap with configurable dimensions, resolution and elevation range.
- Apply PBR materials with albedo, normal, ambient-occlusion and metallic/roughness settings.
- Scatter imported assets as GPU-friendly instances using reproducible seeded placement and optional terrain-height sampling.
- Attach LOD meshes and set camera distance/culling behavior.
- Export a versioned scene document with asset provenance and placements.
- Record scene mesh/vertex/instance metrics. The draw-call figure is an estimate, not a GPU measurement.

## Use

Open `worldforge.html` through a local static server. Import an authored GLB/glTF model and provide its author, source and license before using it in a scene.

## Organic model quality gate

The previous procedural rose prototype was removed after visual review because it did not meet the required resemblance or quality. There is currently no built-in rose generator or rose asset in WorldForge.

A replacement rose must not be described as realistic or accepted based only on geometry tests. It must:
- be inspected in the actual Babylon.js viewport;
- be compared against the user's supplied visual reference;
- show believable petal layering, curvature, natural proportions, stem, sepals and leaves;
- be checked from multiple angles and at close range;
- have its source and license recorded if it is an imported asset.

Do not restore the rejected prototype or add a primitive placeholder as a substitute.

## Important boundaries

- The pipeline does not synthesize arbitrary production-quality models from text and is not a completed Blender replacement.
- No remote asset is downloaded automatically. The operator chooses imported assets and records their provenance.
- The browser scene export is a WorldForge JSON recipe, not a compiled Source BSP.
- Browser rendering and source tests do not prove visual acceptance or real-device FPS. Capture the actual scene and profile on the target device.

## Tests

Run `node --test engine/v2/worldforge-pipeline.test.mjs`.


## Reference-guided geometry workbench

Open `worldforge-reference.html?view=picker` through the same local static server. This is the only supported WorldForge modeler entry point (Viewer v1.0); legacy entry URLs are redirected to this compact viewer.

- Load a photograph as a tracing underlay.
- Draw separate strokes and choose their type independently: smooth swept curves or closed extruded outlines.
- Convert traced strokes into original Babylon.js geometry with adjustable thickness, curve smoothness and radial segments.
- Enforce a per-sweep triangle budget; the model is generated from the traced contours rather than downloaded.
- Export the authored scene as GLB.

This is the first implemented authoring stage, not automatic AI image understanding. The current workflow requires the operator to trace visible contours; automatic object segmentation, multi-view reconstruction and AI-assisted completion remain future work. A single photograph cannot reveal hidden geometry, so hidden sides must not be described as photographically verified.


## Free web reference discovery

The reference workbench can search Wikimedia Commons directly from the browser without an API key or paid image service. Search results are filtered to files marked CC0, Public Domain, CC BY or CC BY-SA; each result displays its source and attribution details. Selecting a result loads the photograph as the tracing underlay. The workbench downloads photographs only, never third-party 3D meshes.

This is a free, public-source discovery path, not an unlimited hosted compute service. Wikimedia may apply fair-use rate limits and network availability rules. Automatic semantic segmentation and remote 3D reconstruction are not implemented by this search feature. No claim is made that the current browser tool can process arbitrary images without compute resources.


## Local image cutout and silhouette-to-geometry

The reference editor includes a quota-free, on-device background-removal helper:
- Load a local image or a Commons reference that permits browser pixel access.
- Switch pointer mode to mark one or more background regions; optional foreground marks protect small subject areas.
- The browser performs seeded colour-connected-region segmentation on a downscaled working copy (maximum dimension 1600 px).
- Export the cutout as transparent PNG; no image pixels are sent to a segmentation service.
- Extract the largest connected silhouette contour from the alpha mask and turn it into an editable outline stroke.
- Build a procedural extrusion from that outline, or continue manual curve tracing for additional parts.

This is classical seeded colour segmentation, not semantic object recognition. It works best when the background is reasonably uniform or visually distinct. Complex, textured backgrounds may require several background seeds and manual correction; it can remove similarly coloured parts of the subject. The contour-to-mesh step is a 2.5D silhouette extrusion, not complete multi-view reconstruction. Browser memory and CPU/GPU availability remain device limits, not service quotas.


## Mandatory professional modeling standard

Before generating or editing a model, follow [worldforge-modeling-standard.md](worldforge-modeling-standard.md). The standard separates single-view relief, constrained reconstruction and multi-view SfM/MVS; requires source-colour preservation; distinguishes contour/surface smoothing, bevel geometry and normal shading; and defines topology, GLB and visual acceptance gates. The current single-photo path must be reported honestly as a photo-derived shallow shell, not full photogrammetry.


## Independent MP5A3 R2 rebuild candidate
- Open `worldforge-mp5-rebuild.html` for the isolated rotatable MP5A3 R2 candidate.
- Source geometry is authored independently in `worldforge-mp5-rebuild.mjs`; it does not use the accepted MP5 preset or its GLB.
- Candidate method is constrained multi-reference parametric reconstruction, **not SfM/MVS**. The available public reference files do not constitute one overlapping photo orbit of the same physical item.
- GitHub Actions validates geometry and exports the actual GLB plus seven view screenshots as the `mp5a3-independent-rebuild-r1` artifact. It does not publish or replace the accepted game asset.


## Provider-independent offline task execution

`worldforge-offline-agent.mjs` is a deterministic local task runner for sweep geometry, polygon extrusion, parametric cat sculpture generation and mesh topology audits. It does not call Gemini, Cloudflare, Meshy or any hosted endpoint.

- Tasks are persisted in IndexedDB; atomic claims and expiring leases prevent duplicate execution across tabs and recover interrupted `running` work after a crash or reload.
- Failed tasks remain visible and can be retried explicitly; duplicate IDs cannot silently replace different work.
- The task payload is data-only: no eval, arbitrary scripts, shell commands or network requests.
- The built-in cat sculpture is an editable, multi-part authored mesh with local PBR materials and a pedestal. It is a provider-free baseline, not yet a visually accepted final sculpture; inspect the face, paws, tail, underside and base from multiple angles.
- The entire cat asset is limited to 40,000 triangles and each component is checked for finite coordinates, valid indices, degenerate faces and closed topology before the generator task is accepted.

This is a deterministic geometry/QA execution layer, not a promise of arbitrary production-quality text-to-3D generation or unlimited device performance.

