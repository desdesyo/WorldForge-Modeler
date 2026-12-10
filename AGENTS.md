# WorldForge agent instructions

These instructions are mandatory for every coding/modeling agent working in this repository.

## First action on every task
1. Read `.worldforge/agent/TOOL_ROADMAP.md` and `.worldforge/agent/TOOL_ROADMAP.json`.
2. Recheck the normative upstream specifications in `desdesyo/CSS-Bot-Community`: `docs/MODELER_CARTOGRAPHER_UNIFIED_WORKSHOP_TZ.md`, `docs/WORLDFORGE_REMASTER_TZ.md`, and `docs/WORLDFORGE_ULTIMATE_TZ.md`; also read this repository's `docs/WORLDFORGE_TEC9_MODELING_TZ.md`, `engine/v2/worldforge-modeling-standard.md`, and `docs/WORLDFORGE_PRODUCTION_AGENT.md`. Use `docs/WORLDFORGE_REMASTER_PROGRESS.md` and `docs/WORLDFORGE_MODEL_REWORK_TRACKER.md` as evidence, not as proof that a feature exists in this repository.
3. Keep the two source programs distinct: Remaster is the architecture/production pipeline; Unified Workshop is the shared technology program. ULTIMATE maps their requirements but does not merge the specialized Modeler and Cartographer interfaces.
4. Inspect the current `main` branch and the relevant implementation before proposing or changing anything.
5. Select the highest-priority incomplete capability that directly blocks the requested task. Update the roadmap only when evidence changes; never mark a tool complete from a stub, UI label, template, mocked response, or metadata flag. Extend an existing roadmap item when requirements overlap; do not add duplicate tasks.
6. Use the existing WorldForge command database/command bridge for model operations. Do not manually edit model geometry, GLB buffers, generated model files, or checkpoints as a substitute for a modeler command.
8. Runtime command-only enforcement is mandatory for every project: external agents may mutate a model only through `run_modeler_command` → `window.worldForgeCommandCenter.execute` → typed validation/handler. Direct workspace mutation methods, raw scene access, primitive/mesh creation, transforms, modifiers, material edits, and checkpoint rewrites must fail with `WORLD_FORGE_COMMAND_ONLY`. If no suitable typed command exists, stop and report the missing capability; never fall back to Babylon.js or a custom generator.
9. Production checkpoint recovery, project opening and export must use typed `PROJECT.CHECKPOINT.RESTORE`, `PROJECT.OPEN_SHARED`, `PROJECT.IMPORT_GLB` and `PROJECT.SAVE` commands. The trusted Playwright fixture may set the page-init test-fixture flag only to access raw Babylon.js scene data for disposable fixture construction; it must not restore checkpoints directly or write user project files.
7. For geometry-tool development, use a dedicated disposable fixture model. Never use a user's accepted production asset as a test fixture.

## Reference-driven asset creation
- Every new authored asset must start with a typed AUTHORING.PLAN.CREATE command linked to at least two saved reference images with SHA-256 provenance. Do not invent missing dimensions, source URLs, authors or licenses; unknown licenses stay unspecified.
- Advance only with AUTHORING.STAGE.COMPLETE in this order: references → blockout → primary-forms → details → technical-review → visual-review. Inspect with AUTHORING.PLAN.INSPECT.
- References and final visual acceptance require an explicit user confirmation dialog. Geometry stages must record distinct fingerprints of actual visible geometry; a note alone is not evidence.
- Technical review must run the live mesh audit. Geometry or material changes after technical review invalidate technical and visual approval.
- The authoring plan orchestrates work; it does not authorize direct Babylon.js editing or bypass missing typed commands. If a needed operation is unsupported, stop and add the typed capability first.

## Universal project/model access rules
- The command bridge, automation runner, save/version pipeline and project selector are project-agnostic. Never hardcode TEC-9 R4, Navaja, or any one model ID as the only editable target.
- Every existing shared project may be selected by its exact projectId/modelId, opened for editing with `PROJECT.OPEN_SHARED`, with GLB intake through `PROJECT.IMPORT_GLB`, and edited through the typed command bridge. `PROJECT.SAVE` exports the selected identity; the runner appends a version to that project's directory. `PROJECT.CHECKPOINT.RESTORE` rejects a checkpoint whose modelId differs from the active project. New projects receive a caller-supplied unique ID.
- Resolve the selected project's directory, metadata, checkpoint and version history from its ID; never write another project's paths.
- Preserve existing versions by appending a new version before updating the current asset. Do not silently overwrite another project or reuse an existing ID during the create-new-project workflow.
- TEC-9-specific reference-copy/audit workflows may remain specialized, but they must not constrain generic modeling commands or generic project automation.
- Existing approved assets are not globally hard-locked to one model. Protect data through explicit per-project metadata locks only when the user has marked that project immutable; otherwise allow normal command-driven editing with versioned rollback.
- Keep disposable tool tests isolated from user assets. A test fixture must never be mistaken for a production project.
- Do not weaken the typed command-only runtime guard, schema validation, topology/geometry audits, checkpoint identity matching, version history, or user approval gates. Legacy workspace `save_project`, `saveProject`, `openProject`, `deleteProject`, `importGLBBase64`, and direct checkpoint restore are blocked outside the typed command center.

## Tool implementation rules
- A tool is implemented only when it has a real geometry/material operation, a typed command with validated arguments, deterministic output, failure handling, regression tests, and an isolated browser fixture where visual/geometry behavior matters.
- No fake buttons, template-only commands, aliases that simulate unavailable algorithms, or success responses without changed/verified output.
- Keep algorithm names honest: current surface-refinement Remesh is not Voxel/SDF Remesh or Decimate. Implement and report those as separate capabilities.
- Preserve UVs, material assignments, hard edges, holes, disconnected parts, transforms, and component identity where the algorithm claims to preserve them. Document any unavoidable loss.
- Add budgets and cancellation/abort paths for expensive operations; fail clearly before exhausting browser memory.
- Keep mobile-browser performance in mind. Heavy reconstruction/retopology may be an isolated offline worker, but it must have a documented input/output contract and reproducible results.

## Mandatory verification before declaring completion
- Run relevant unit/regression tests and syntax checks.
- Run the isolated browser fixture on the same commit being reported.
- Capture actual PNG evidence and a machine-readable JSON report with model/fixture ID, command, input/output vertex and triangle counts, topology results, timings, warnings and errors.
- Check browser console/page errors and export/import round-trip where applicable.
- For visual tools, inspect the actual rendered result from multiple views; tests alone are not artistic acceptance.
- Ensure all evidence, tests and deployment refer to the same commit SHA. If they do not, state the mismatch and do not claim a unified PASS.
- Never claim completion if any required stage is skipped, mocked, blocked, or only documented.

## Scope discipline
- Make the smallest change that advances the highest-priority required capability.
- Do not alter unrelated game projects, maps, runtime behavior, or user assets.
- Keep the roadmap internal to the agent workflow: do not add it to the Modeler menus, panels, command palette, public end-user help, or project UI.
