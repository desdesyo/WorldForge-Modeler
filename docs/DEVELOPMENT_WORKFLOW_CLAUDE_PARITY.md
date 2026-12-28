# WorldForge Modeler — Claude-parity development workflow

**Scope:** mandatory workflow for coding and modeling agents working in this repository. This document governs engineering order; it does not replace typed-command safety, asset-specific requirements or final acceptance gates.

## Core correction

Regression tests do not gate the start of implementation. First understand the requested result, inspect the baseline and protect existing work. Once those conditions are met, implement a complete first unit. Then build/run it, run relevant regression and browser/geometry checks, inspect the real result, repair defects and repeat.

There are two distinct gates:

- **Implementation-start gate:** clear target, constraints, current repository state, safe branch and acceptance criteria.
- **Final acceptance gate:** relevant tests, runtime/browser evidence, geometry/material validation and visual comparison have passed. Only then may the work be called accepted or be merged/published under the applicable authorization.

## End-to-end sequence

1. **Understand the target.** Capture the exact user request, intended object/function, project and delivery form. Preserve the requested product type; do not substitute a viewer, demo, template, blockout or infrastructure-only deliverable.
2. **Inspect the baseline.** Read current MAIN, relevant open PRs, branch/HEAD/base SHAs, code, tests, roadmap and previous evidence. Record existing failures and avoid overwriting another agent's work.
3. **Start implementation.** Create a safe branch and implement a complete useful unit immediately. Do not wait for unrelated or not-yet-relevant regression checks to pass.
4. **Implement missing capabilities properly.** If the operation is absent, add a real typed command through the existing command database/bridge: schema, argument validation, handler, deterministic behavior, failure handling, focused tests and isolated fixture. Runtime requests remain fail-closed until this exists. Never bypass the command-only guard with direct Babylon.js, raw scene mutation or untyped generators.
5. **Build and run.** Execute the first complete implementation in the target runtime. Verify actual behavior and output, not merely code presence or a planner response. Save a checkpoint/commit so the result is reproducible.
6. **Run regression after implementation.** Run relevant unit/source, syntax/build, geometry/runtime and isolated browser fixtures. Check logs and exact HEAD. Treat failed, cancelled, action-required, incomplete or uninspected runs as non-PASS. Compare pre-existing failures with the baseline and distinguish them from regressions caused by the change.
7. **Independently inspect the result.** Compare it against the original request. For 3D assets inspect silhouette, proportions, component breakdown, surfaces, topology, normals/winding, materials/opacity, intersections, editability, 14 views where applicable, and save/reopen/GLB round-trip where required. For UI/features verify actual interactions and responsive behavior.
8. **Fix root causes.** Record concrete defects with logs, parts, views and reproduction steps. Repair causes, not symptoms; do not mask defects with lighting/camera tricks, broad exceptions or lowered thresholds. Re-run affected tests and the same visual checks.
9. **Repeat until accepted or blocked.** Continue implementation → build/run → relevant regression → visual review → correction. If blocked by an external dependency or missing user decision, record exact evidence and one next action.
10. **Handoff and release.** Record branch, HEAD/base SHA, changed files, checks/run IDs, artifacts, known limitations and next step. Merge/publish only with required authorization. Verify the exact deployed URL and real browser behavior before sharing it.

## Authoring quality benchmark

Use the accepted Claude game-ready AK-74 as the quality/method benchmark, not as geometry to copy:

- deliberate object-specific component decomposition;
- appropriate construction method for each part (profiles/sections, loft, sweep, lathe, extrusion, bevel and other suitable operations);
- correct recognizable proportions and silhouette;
- coherent finished surfaces, topology and material assignments;
- real multi-view inspection and targeted repair;
- editable scene and verified persistence/export where required.

Do not demand photorealism, external photo references or a formal AUTHORING.PLAN for every ordinary unconstrained/stylized request. Use reference-driven planning when the user requests reference matching or a particular workflow (such as an MFG/TEC-9 asset pipeline) requires it. Never fabricate reference provenance or unseen dimensions.

## ChatGPT and Claude execution discipline

- Work sequentially, not concurrently, on the same task/branch.
- ChatGPT performs the bulk of implementation, routine fixes, tests, CI, browser checks, integration and documentation.
- Reserve limited Claude usage for difficult architecture, independent review, hidden defects and critical corrections.
- Preserve the other agent's branch and commits. Handoffs include exact branch/HEAD/base, files, tests, evidence, unresolved issues and one next task.
- Keep Claude Free usage margin; finish a coherent unit, commit and handoff before the budget becomes risky.

## Non-negotiable distinctions

- Implementation is not acceptance.
- A build or green CI is not proof of correct geometry or visual quality.
- A blocked runtime request is not a reason to abandon the engineering task when the missing typed capability can be implemented.
- Regression gates protect acceptance; they do not postpone the first implementation.
- No random primitives, one-off whole-object templates, direct scene bypass, fake success, or unverified links.
- Never lower a quality gate just to obtain PASS or overwrite accepted work.

**Short form:** Understand → preserve baseline → implement → build/run → regression → visual review → fix root causes → repeat → accept → release → record evidence.
