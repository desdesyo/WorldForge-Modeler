# WorldForge remote command mailbox

The blue Modeler can receive typed commands without the user opening its UI or manually operating the editor.

## Submit a command

Create one JSON file on `main` at:

- `logs/command-bridge/inbox/<commandId>.json` for a queue of requests, or
- `logs/command-bridge/inbox.json` for compatibility with the original single-command inbox.

Example (read-only inspection):

```json
{
  "schema": "solo.worldforge.remote-command/v1",
  "status": "pending",
  "commandId": "inspect_20261227_001",
  "targetProjectId": "knife-01",
  "createdAt": "2026-12-27T00:00:00.000Z",
  "command": {
    "op": "MODEL.INSPECT"
  }
}
```

The `targetProjectId` must already exist in `engine/v2/generated/worldforge-projects/index.json`. Both `knife-01` and the existing shared reference form `shared:knife-01` resolve to the same stored project. Commands use the same typed operation schema and validation as the in-browser Command Center. `BATCH.RUN` is supported (maximum 50 child commands). Project creation, switching and checkpoint restoration are deliberately excluded from the mailbox.

## Autonomous execution

A push of a new inbox file starts `.github/workflows/worldforge-remote-command-bridge.yml`. The workflow:

1. Selects the oldest command without a result.
2. Checks its envelope, expiry, project identity and implemented command capabilities.
3. Opens the selected shared project in the blue Modeler through the existing Playwright runner.
4. Executes the typed command through `window.worldForgeCommandCenter`.
5. Runs `AUDIT.GEOMETRY` after every mutating command; a failed audit blocks checkpointing.
6. Saves successful changes as a new version on `main`, preserving the previous version.
7. Writes a command-scoped result to `logs/command-bridge/results/<commandId>.json` and queues the next pending item.

The workflow uses its scoped GitHub Actions token. No personal token is stored in the repository or browser code.

## Result states

- `completed`: the Modeler command completed and, for mutations, the geometry audit passed and the checkpoint was saved.
- `failed`: validation, browser execution, geometry audit or persistence failed. The error is recorded in the result JSON.

Read-only commands return inspection data without creating a new model version. Mutating commands never report success before the Modeler and audit gates pass.

Inbox files are immutable requests. A claim is committed before browser execution, and the matching result is committed after completion. Existing claims/results are never executed twice; a claim without a result indicates an interrupted run and requires explicit recovery rather than an unsafe automatic retry.
