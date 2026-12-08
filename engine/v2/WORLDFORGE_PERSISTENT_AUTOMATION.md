# WorldForge persistent automation contract

This is a permanent internal modeler capability. It is not a user-facing button or a chat-only procedure.

## Single source of truth

- Protected project: `tec9-r4-authored-independent-v2` (TEC-9 R4).
- Source branch: `main`.
- The original R4 project ID is immutable for this runner. The runner must refuse any other active project.
- Each verified stage produces a new version and a backup under `generated/worldforge-projects/tec9-r4-authored-independent-v2/versions/`.
- The checkpoint and separate Low Poly asset are stored under that project's `automation/` directory.
- Never create a replacement project, switch to R3, or silently change the protected project ID.

## Modeler-owned contract

`window.__WORLDFORGE_WORKSPACE__.automationProfile` declares the project, workflow, runner, checkpoint schema, and manual approval gates.

`inspectAutomation()` reads the real MFG autopilot state.

`runAutomationStage()` is the only stage-execution entrypoint for the GitHub runner. It calls the existing `window.worldForgeCommandCenter.execute({op:"AUTOPILOT.RUN_CURRENT_STAGE"})`, then independently checks that the modeler's own evidence advanced the current stage. It never writes success evidence itself.

The runner is intentionally thin:
1. Open the protected R4 project in Chromium.
2. Restore the last checkpoint into the existing modeler.
3. Read the modeler-owned automation profile and verify the project identity.
4. Ask the modeler to inspect and execute exactly one current stage.
5. Export the GLB and checkpoint only after the modeler verifies stage completion.
6. Commit a versioned backup and checkpoint to MAIN.
7. Queue the next run unless the modeler reports a manual gate.

## Manual approval gates

References, Blockout, High Poly, visual review, and final acceptance remain user-approved. The runner must stop at these gates and must never manufacture approval.

## Workflow trigger

GitHub Actions runs on a manual dispatch and when the modeler, its MFG pipeline, or runner implementation changes on MAIN. Checkpoint commits do not match those source-path filters; the runner queues the next one-stage run explicitly, avoiding a push-trigger loop.

## Safety and failure policy

- No extra UI controls are added for the user.
- No personal GitHub token is stored in the repository or modeler; the workflow uses its scoped `GITHUB_TOKEN`.
- A stage that fails to produce modeler-verified evidence is not checkpointed as complete and cannot advance the pipeline.
- Visual similarity and acceptance are not automated.
- A failed browser/WebGL session must be reported as failed, never represented as a successful modeling stage.
