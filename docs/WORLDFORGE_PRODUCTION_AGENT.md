# WorldForge Production Agent

Updated: 2026-12-07  
Entry point: `engine/v2/worldforge-reference.html`  
Planner: `engine/v2/worldforge-production-agent.mjs`

## What it does

The Production Agent is a deterministic, bounded router inside the blue modeler. It reads the user's request and routes every model mutation through the typed WorldForge command bridge. A runtime guard rejects direct workspace mutations, raw scene access, and generator-based creation attempts with `WORLD_FORGE_COMMAND_ONLY`. If a required command does not exist, the current runtime request fails closed; this is a capability gap, not the end of the engineering task. The coding agent must implement the missing typed command (schema, validation, handler, deterministic output, failure handling and tests) inside the existing architecture, then resume the authoring task. It must never bypass the guard with direct Babylon.js or untyped mutation.

1. Inspect Babylon.js, GLB exporter and importer availability.
2. Execute only validated `run_modeler_command` operations; a missing command is a hard blocker.
3. Run structural geometry QA and the 14-view visibility/material QA.
4. Export GLB, re-import it for round-trip verification, and publish to the shared WorldForge asset bridge.
5. Accept only when the same active model has fresh QA evidence and the GLB round-trip/handoff succeeds.

The plan executor rejects unknown tools, unexpected arguments, repeated identical tool calls, failed steps and missing technical acceptance evidence.

## Current specialist allowlist

- `p90` — authored non-functional P90 exterior game prop (first MFG pipeline test)
- `tec9` — authored TEC-9 model
- `ak74` — authored AK-74 model
- `mp5a3-r4` — authored MP5A3 model
- `cat-figurine` — authored cat figurine
- `cottage` — authored cottage architecture
- `tarrhun-bottle` — authored bottle
- `gaming-monitor` — authored monitor
- `car-wheel` — authored wheel
- `diamond-fork` — authored diamond fork
- `ballpoint-pen` — authored pen

These are legacy authored presets/generators, not command-driven modeling tools. They may be opened for inspection, but new creation requests cannot invoke them. Such requests are blocked until a complete command-based, reference-driven stage plan exists. Unknown unsupported objects are also blocked.

## Reference routing

- No references + a supported object: route to its authored specialist.
- Two or more prepared views: open Multi-view reconstruction. It is an orthographic visual hull, not photogrammetry; it cannot recover unseen concavities or texture detail.
- One photograph or explicit image/reference request: route to the reference workbench. A single view cannot establish hidden-side geometry.
- Unknown object or ambiguous multiple specialist matches: block with a reason. Never fall back to cubes, cylinders or random natural-asset primitives.

## MFG enforcement and P90

P90 is the first MFG pipeline acceptance task. The MFG stage-evidence gate remains required, but the Production Agent may not create a candidate through a specialist generator. It must build and edit through typed commands before entering MFG acceptance. The current P90 first pass is in progress: high-poly exterior geometry and initial UV0 coordinates exist; low-poly, validated UVs, bake, final PBR texture validation and export acceptance remain incomplete. The gate intentionally blocks final publication and DONE status until those stages have actual evidence. This is a real acceptance barrier, not a claim that all MFG tools are already implemented.

The same stage gate applies to P90, TEC-9, AK-74 and MP5A3. A creation request cannot bypass the command-only guard or incomplete MFG stages to obtain an inspectable candidate or final acceptance.

## Reference-driven hunting-knife command route

A request to create a hunting-knife game prop now follows a separate reference-gated path:

1. Require at least two saved photographs and their exact library IDs.
2. Require an active, separate editable project; do not use an accepted asset as a draft.
3. Create or inspect a typed `AUTHORING.PLAN` with SHA-256 reference provenance and millimetre units.
4. Stop at the explicit human reference-approval gate before any geometry mutation.
5. Subsequent geometry must be authored only through typed WorldForge commands. No local primitive builder, photo-relief shortcut, generated placeholder, or direct Babylon.js mutation is used by this route.

This is the command-plan intake layer, not a completed hunting-knife asset. It deliberately creates no geometry. Blockout, primary forms, detailing, topology/UV/PBR, visual comparison and runtime acceptance remain separate work and must not be reported complete until their evidence exists.

## Acceptance boundaries

A technical PASS means the chosen specialist ran, geometry/material/visibility checks passed, and the GLB round-trip was verified before shared-library publication. It does **not** mean GTA VI / AAA artistic quality has been established. Artistic similarity still needs reference-based multi-view evaluation and human visual acceptance.

The router is local and provider-independent. It does not call a paid API, use API keys, run arbitrary code, or claim neural-network training.

## Browser access

[Open the blue modeler](https://desdesyo.github.io/CSS-Bot-Community/engine/v2/worldforge-reference.html)

## Current validation

- WorldForge Pipeline #1840 on `906108c0`: success.
- Earlier Native Modeler tests #58 exposed a real specialist-matching regression (over-escaped word-boundary regex); corrected in `906108c0`. Pipeline #1840 passed after the correction.
- Offline Assets Smoke #654 failed at the UV bake browser assertion because the test tried to bake TEC-9, whose production materials are intentionally protected/incompatible. The test now adds a known compatible static UV0 PBR fixture to test the bake contract without weakening production protection. The new browser run is pending.
- A passing browser smoke is still required before claiming full runtime acceptance of the latest modeler page.

## Mandatory MFG production workflow

The blue modeler must follow the user-mandated ordered game-asset pipeline in [`engine/v2/worldforge-modeling-standard.md`](../engine/v2/worldforge-modeling-standard.md), section 17, based on MFG's “Пайплайн создания оружия для игр в Blender” (https://render.ru/ru/MFG/post/24876).

The required stages are: reference intake -> high-poly blockout -> high-poly primary forms -> high-poly detailing/edge treatment -> low-poly retopology/optimization -> UV unwrap -> baking -> PBR texturing -> final render and game export. Keep each stage and its intermediate files/version independently inspectable. Temporary primitives are permitted only during blockout and must be replaced by authored final geometry. Never claim a stage is complete without stage-specific evidence. If a capability is missing, report it as blocked/not implemented rather than simulating it. This rule is permanent and applies to every new blue-modeler session and every supported asset specialist.



## Executable MFG Workbench (current implementation)

The blue modeler now contains an operational MFG Workbench, not just a stage description:

- **Reference intake:** requires 2+ locally saved images and explicit user confirmation.
- **Preserved source versions:** Blockout and High Poly Master are serialized as real mesh buffers and stored in IndexedDB. The High Poly geometry fingerprint must differ from Blockout.
- **Low Poly:** creates a separate mesh hierarchy using Babylon's Quadratic simplification API (quality 0.72 for this first pass; meshes under 120 triangles are preserved). It fails if the simplifier is missing or the result does not reduce the triangle count.
- **UV:** inspects actual UV0 arrays for coverage, matching vertex count, finite/in-range values and degenerate UV triangles. Island overlap, seam layout, padding and texel density are not yet verified.
- **Bake:** the current atlas baker creates Base Color and ORM. It does not yet create a true tangent-space Normal or geometric AO bake; the final MFG gate intentionally refuses acceptance while these outputs are missing.
- **PBR:** validates actual PBR material instances and texture/parameter presence; visual/artistic review remains separate.
- **Final gate:** after preflight, GLB export/re-import is checked by a separate final stage before acceptance.

This is a real first operational implementation, but it is not yet a complete MFG pipeline. P90 remains IN_PROGRESS until every gate is passed with actual evidence. No metadata-only stage flags can override these checks.


### Production Agent tool execution

The MFG-gated specialists (P90, TEC-9, AK-74, MP5A3) now receive the following executable plan after current-model inspection:

1. Verify 2+ saved reference views and explicit user approval
2. Verify saved Blockout snapshot
3. Verify saved, geometrically distinct High Poly Master
4. Create a separate Low Poly with Babylon Quadratic simplification
5. Inspect actual UV0 buffers
6. Bake Base Color + ORM atlas
7. Inspect actual PBR materials
8. Run evidence-based MFG preflight, GLB export/re-import, final MFG audit, and acceptance

The first three are approval gates: the user confirms references and saves the two source versions in the Workbench. The Production Agent performs steps 4–7 itself. Missing inputs or unsupported operations stop the plan with an explicit error. Because the current baker still lacks true Normal/AO maps, preflight remains blocked after Base Color/ORM; this is intentional.


## Engineering workflow for Production Agent capability gaps

The runtime Production Agent remains fail-closed when a command is unavailable. The development workflow must not stop at reporting that failure. Once the requested outcome and safe branch are established, the coding agent implements the missing typed operation through the existing command database/bridge, adds validation and failure handling, tests it on a disposable fixture, then returns to the original authoring request. Do not require the full regression suite to pass before beginning this implementation. Run the relevant regression and browser/geometry checks after the first complete implementation, then perform independent visual review and fix root causes.

This does not authorize direct scene mutation, custom generator bypasses, random primitive substitution, or weakening of technical/visual acceptance. Reference/MFG gates remain mandatory only for workflows that explicitly require them; ordinary unconstrained/stylized requests do not automatically require external photographs or a formal AUTHORING.PLAN.
