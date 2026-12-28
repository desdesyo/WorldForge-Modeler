# TEC-9 Classic — Independent Review Handoff

**Status:** first complete editable model exists and round-trips, but visual acceptance is not met. Do not merge or publish.

## Current work

- Working branch: `chatgpt/tec9-classic-authoring-clean-20261229`
- Project: fresh static classic TEC-9 game prop in the blue WorldForge Modeler.
- Scope is visual/game-ready only; no functional internals or operating mechanism.
- Best measured authoring checkpoint: source and build-runner contents restored from commit `3708bf0547de09836400023b36af774fc203b25b` on the prior working branch.
- Best browser build evidence: [GitHub Actions run 52354093719](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/52354093719).
- The run artifact contains the 14-view set, 4×4 contact sheet, left/right silhouette overlays, project inspection and round-trip evidence. Artifact name: `tec9-classic-authored-evidence`.

## Verified facts

- 74 editable meshes; 15,472 triangles.
- World and viewmodel projects were saved through `PROJECT.SAVE`, reopened through `PROJECT.OPEN_SHARED`, inspected and orbit-tested.
- Geometry audit, focused authoring tests and full Modeler regression passed on the best checkpoint.
- Reference images were imported and confirmed through typed MFG commands.
- Silhouette gate remains unchanged at 72%; best checkpoint scored **61.9% left / 60.1% right**, so both views are rejected and the build is not accepted.
- No MAIN merge, deployment or publication has occurred.

## Experiments already tried — do not repeat blindly

- Corrected the left-reference flip setting based on orientation diagnostics; current configured camera/reference orientation was the best measured option.
- Reduced top rail/sight height, refined magazine proportions and kept the receiver silhouette close to the references.
- Manual grip X shifts and a global scale change reduced the score; those changes were reverted.
- A compact lower-frame/trigger-guard variant scored worse; reverted.
- Typed `GEOMETRY.DEFORM` +Y translation on lower-frame/trigger parts scored about 61.8/59.6; no useful improvement.
- Typed trigger-guard scale deformation did not materially change the silhouette score.
- Typed local X translation of the full grip assembly by -20 mm dropped the score to 50.8/48.9; reverted.
- The best source checkpoint is restored in this branch. Failed experiments are evidence, not candidate final geometry.

## Independent review task

Inspect the actual images in run 52354093719, especially:

- `00-world-silhouette-diagnostic.png`
- `15-contact-sheet-4x4.png`
- the individual left/right profile renders and reopened-project views.

Determine which exact component(s) account for the remaining excess/missing silhouette. Do not infer the culprit from component names alone; use the overlay and saved project inspection. The receiver and magazine are substantially closer than the remaining lower receiver / trigger / grip assembly.

Return one precise, object-specific correction proposal:
1. exact target mesh/component(s);
2. whether the issue is position, silhouette profile, thickness or camera/reference mapping;
3. a minimal typed-command or profile/section adjustment;
4. expected effect on both left and right views;
5. the smallest verification run needed.

**Do not lower the 72% threshold, do not bypass the typed command bridge, do not alter MAIN, do not touch PR #63, and do not perform a broad refactor.** Preserve this branch and keep the review bounded to the visual mismatch. Work sequentially; do not overlap edits with ChatGPT.
