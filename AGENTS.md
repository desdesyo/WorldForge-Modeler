# WorldForge agent instructions

These instructions are mandatory for every coding/modeling agent working in this repository.

## Mandatory development sequence — Claude-parity workflow

This section controls the order of engineering work. It does not weaken the typed-command safety model or the final acceptance requirements below.

**Regression tests are not a prerequisite for starting implementation.** Do not hold an assigned task at the pre-implementation stage while attempting to pass tests for code that has not yet been implemented. Existing baseline checks may be inspected to understand current health, but the implementation must begin once the task, target result and safe work boundary are clear.

Use two separate gates:

- **Implementation-start gate:** understand the requested outcome and constraints, inspect current MAIN/PR/branch state, preserve other work, choose a safe branch and define observable acceptance criteria. Once these are clear, start implementation immediately.
- **Final acceptance gate:** after a concrete implementation exists, run the relevant build, regression, runtime/browser, geometry/material and visual checks. Do not merge, publish or call the work complete until the applicable checks and evidence pass.

Required cycle:
1. Define the exact user-visible result and acceptance criteria. Keep the requested product/asset type unchanged.
2. Inspect current MAIN, relevant open PRs, branch/HEAD/base SHAs, existing implementation, current failures and prior evidence. Never overwrite another agent's branch or work.
3. Start the actual implementation in a dedicated branch. Deliver a complete useful unit, not just a plan, stub, placeholder, infrastructure-only change or random primitive blockout.
4. If the required typed modeling operation is missing, do not bypass the command-only runtime guard. Implement the smallest real typed command/capability (schema, validation, handler, deterministic output, failure handling and focused tests) as part of the task, then use it to continue authoring. A runtime request may fail closed while the capability is absent; that runtime block is an engineering gap to implement, not a reason for the coding task to end at a status report.
5. Build and run the first complete implementation. Verify that the actual target project/runtime uses it and that it produces the requested result.
6. Only now run the applicable regression suite and isolated browser/geometry fixtures. Inspect failures, identify root causes, fix them and rerun affected checks plus necessary regression coverage.
7. Independently inspect the real output against the original request. For 3D assets, inspect proportions, silhouette, component construction, surfaces, topology, normals/winding, materials/opacity, 14 views where applicable, editability and save/reopen/GLB round-trip as required.
8. Repeat implementation → build/run → focused regression → visual review until accepted or a concrete external blocker is evidenced.
9. Verify all reported tests/evidence refer to the same exact HEAD. Prepare a concise handoff/PR with changed files, branch/commit, run IDs, evidence, unresolved issues and one next step.
10. Merge/publish only under the task's authorization and project rules. Verify the actual deployed URL and runtime before sharing it.

Do not confuse a green workflow with a correct model, a successful build with final acceptance, or a regression gate with permission to begin work. Preserve existing accepted work and never lower a gate merely to obtain PASS.


## First action on every task
1. Read `.worldforge/agent/TOOL_ROADMAP.md` and `.worldforge/agent/TOOL_ROADMAP.json`.
2. Recheck the normative upstream specifications in `desdesyo/CSS-Bot-Community`: `docs/MODELER_CARTOGRAPHER_UNIFIED_WORKSHOP_TZ.md`, `docs/WORLDFORGE_REMASTER_TZ.md`, and `docs/WORLDFORGE_ULTIMATE_TZ.md`; also read this repository's `docs/WORLDFORGE_TEC9_MODELING_TZ.md`, `engine/v2/worldforge-modeling-standard.md`, and `docs/WORLDFORGE_PRODUCTION_AGENT.md`. Use `docs/WORLDFORGE_REMASTER_PROGRESS.md` and `docs/WORLDFORGE_MODEL_REWORK_TRACKER.md` as evidence, not as proof that a feature exists in this repository.
3. Keep the two source programs distinct: Remaster is the architecture/production pipeline; Unified Workshop is the shared technology program. ULTIMATE maps their requirements but does not merge the specialized Modeler and Cartographer interfaces.
4. Inspect the current `main` branch and the relevant implementation before proposing or changing anything.
5. Select the highest-priority incomplete capability that directly blocks the requested task. Update the roadmap only when evidence changes; never mark a tool complete from a stub, UI label, template, mocked response, or metadata flag. Extend an existing roadmap item when requirements overlap; do not add duplicate tasks.
6. Use the existing WorldForge command database/command bridge for model operations. Do not manually edit model geometry, GLB buffers, generated model files, or checkpoints as a substitute for a modeler command.
8. Runtime command-only enforcement is mandatory for every project: external agents may mutate a model only through `run_modeler_command` → `window.worldForgeCommandCenter.execute` → typed validation/handler. Direct workspace mutation methods, raw scene access, primitive/mesh creation, transforms, modifiers, material edits, and checkpoint rewrites must fail with `WORLD_FORGE_COMMAND_ONLY`. If no suitable typed command exists, implement the missing typed capability through the existing command architecture, add focused tests and an isolated fixture, then continue the assigned task. Never fall back to Babylon.js or an untyped custom generator.
9. Production checkpoint recovery, project opening and export must use typed `PROJECT.CHECKPOINT.RESTORE`, `PROJECT.OPEN_SHARED`, `PROJECT.IMPORT_GLB` and `PROJECT.SAVE` commands. The trusted Playwright fixture may set the page-init test-fixture flag only to access raw Babylon.js scene data for disposable fixture construction; it must not restore checkpoints directly or write user project files.
7. For geometry-tool development, use a dedicated disposable fixture model. Never use a user's accepted production asset as a test fixture.

## Reference-driven asset creation
- Use a reference-driven AUTHORING.PLAN when the user requests reference matching, when the specific asset workflow (for example the MFG/TEC-9 route) explicitly requires it, or when the available evidence is insufficient to author the requested result honestly.
- Do not impose external photo references or a formal AUTHORING.PLAN on every ordinary modeling request by default. For an unconstrained/stylized asset, proceed from the user's description and the agreed visual target; state any meaningful assumptions rather than inventing reference provenance.
- When a reference-driven plan is required, link saved reference images with SHA-256 provenance; do not invent dimensions, source URLs, authors or licenses. Unknown licenses stay unspecified.
- Advance a required staged plan only with AUTHORING.STAGE.COMPLETE in its defined order and inspect with AUTHORING.PLAN.INSPECT.
- Explicit user confirmation remains required for reference approval and final visual acceptance where those product gates apply. Geometry stages must record distinct fingerprints of actual visible geometry; a note alone is not evidence.
- Technical review must run the live mesh audit. Geometry or material changes after technical review invalidate technical and visual approval.
- The authoring plan orchestrates work; it does not authorize direct Babylon.js editing or bypass missing typed commands. If a needed operation is unsupported, implement the typed capability first, then continue through the command bridge.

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
