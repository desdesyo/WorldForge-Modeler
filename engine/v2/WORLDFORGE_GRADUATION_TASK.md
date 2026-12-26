# WorldForge Modeler — graduation capstone and completion-of-training contract

Status: active acceptance specification
Schema: `solo.worldforge.graduation/v1`
Owner: WorldForge Modeler / blue standalone editor
Source of truth: `main`; implementation branch: `feature/gamer-language-semantic-lexicon`

## Mission

Complete the Modeler's operational learning so that a user can describe an object, interior, exterior location or game environment in ordinary Russian/English (including inflection, gamer slang and domain terms), and the Modeler independently:

1. understands the requested result and the context;
2. distinguishes explicit requirements from inferred defaults;
3. asks a focused question only when a critical ambiguity cannot be resolved;
4. decomposes the result into meaningful editable objects and components;
5. chooses appropriate modeling skills and methods;
6. constructs an executable plan using only registered typed WorldForge commands;
7. creates actual geometry and a coherent editable scene;
8. inspects, critiques and repairs its own result;
9. saves, reopens and verifies the same project without losing geometry or scene structure;
10. reports evidence and limitations honestly.

This is operational capability training and validation through reference cases, skills, feedback and regression gates. It is **not** a claim that model weights have been fine-tuned.

## Non-negotiable rules

- Understanding words is not modeling. A semantic parse, scene outline or command plan is not a completed asset.
- A task is complete only after real geometry exists in the active project, scene structure is valid, technical checks pass, save/reopen succeeds and the result passes visual review.
- No random primitive stand-ins for buildings, furniture, vehicles, organic forms or complex props.
- No silent replacement of an unsupported request with a different object, preset, procedural template or unrelated specialist.
- No direct Babylon.js mutation, raw geometry injection or arbitrary code execution around the typed command bridge.
- No invented coordinates for relations whose entities/direction are unresolved. Preserve constraints and request only the missing binding.
- Never claim an operation, export, repair, save, browser check or visual acceptance that has no corresponding evidence.
- Keep source/reference assets and accepted project versions immutable; work in an isolated editable project/checkpoint.
- Use the existing scene graph, typed geometry pipeline, transaction/history and project persistence. Do not create a parallel unsynchronized scene state.
- Technical pass does not equal artistic acceptance. Human visual review remains a distinct gate.

## Competency curriculum

| Gate | Competency | Required evidence |
|---|---|---|
| G0 | Language intake | Russian/English normalization, inflection, spelling variants, gamer slang, abbreviations, aliases and context-sensitive polysemy |
| G1 | Intent and constraints | Create/edit/inspect/export intent; dimensions, units, count, storeys, materials, style and preservation requirements separated into explicit vs inferred |
| G2 | Scene understanding | Correct classification of prop, hard-surface object, furniture, interior, architecture, landscape, residential environment, vehicle and RPG environment |
| G3 | Decomposition | Stable named objects/components, parent-child ownership, semantic roles and dependencies; no missing explicit objects |
| G4 | Spatial reasoning | Entity-bound inside/near/front/behind/opposite/above/below/surrounded-by/connected-to constraints; no guessed endpoints or coordinates |
| G5 | Method and skill selection | Choose a registered specialist/method based on shape, topology, reference availability, material and target platform; report missing capabilities |
| G6 | Typed authoring | All mutations use registered WorldForge command schemas and active project/model identity; unsupported commands stop safely |
| G7 | Scene assembly | Real editable meshes attached to stable scene objects; valid transforms, hierarchy, dependencies and atomic transaction |
| G8 | Self-critique and repair | Compare actual vs expected components, silhouette, proportions, topology, normals, scale, UVs, materials and spatial constraints; repair through typed commands |
| G9 | Persistence and delivery | Save, reopen/import round-trip, preserve scene graph and editability, verify GLB/project identity and provide evidence |
| G10 | Visual acceptance | Required 14-view inspection, no blocking visual/technical defects, human review recorded separately from automated score |
| G11 | Feedback learning | Convert confirmed user corrections into versioned rules/examples; regression-test them and never overwrite accepted reference assets |

## Mandatory capstone scenarios

### C1 — Gamer-language hard-surface prop
Input examples: “старый калаш”, “эмка”, “авик”, “дигл”, “длинный магазин”, “оптика”, English equivalents and inflected forms.
Pass conditions:
- resolve aliases to canonical concepts without duplicate object mentions;
- preserve wear/material/shape constraints;
- distinguish weapon magazine from retail shop using context;
- request clarification for genuinely ambiguous wording;
- use a non-functional game-prop scope;
- require appropriate reference/authoring capability and typed commands;
- never fabricate functional specifications or claim a model exists before authoring.

### C2 — Library interior
Example: “Создай старую городскую библиотеку с большим читальным залом, книжными стеллажами, столами, стульями, окнами и тёплым светом”.
Pass conditions:
- classify as an interior within a building;
- preserve all explicitly named objects;
- infer only clearly labeled defaults (walls, floor, ceiling, circulation, task lighting);
- build a coherent room volume and readable circulation, not a pile of isolated boxes;
- bind furniture, shelves, windows and lighting to the scene graph;
- validate proportions, openings, mesh intersections, topology, materials and lighting.

### C3 — Residential courtyard
Example: “Построй жилой двор с одноэтажными зданиями, дорожками, деревьями, газонами, скамейками и фонарями”.
Pass conditions:
- classify as an outdoor residential environment, not one cottage;
- enforce exactly one storey for every requested residential building;
- compose buildings around a shared courtyard with coherent pedestrian circulation;
- preserve explicit trees, paths, lawns, benches and lights;
- resolve entrances, setbacks and building-to-path relationships;
- validate no accidental multi-storey structures, blocked paths or major intersections.

### C4 — RPG village
Example: “Сделай фэнтези-деревню: таверна у центральной площади, кузница напротив, жилые дома вдоль дороги, река за деревней”.
Pass conditions:
- classify as an RPG environment/world layout;
- build distinct architectural identities for tavern, smithy and houses;
- bind every spatial relation to explicit entity IDs and correct endpoints;
- produce coherent roads, public space, terrain/water boundary and navigable routes;
- preserve fantasy style/material/age constraints;
- validate composition from player-height and overview camera views.

### C5 — Unseen mixed-domain brief
A held-out description combining at least two domains, e.g. a workshop interior opening onto a residential yard, with explicit counts, materials and spatial relations.
Pass conditions:
- no hardcoded whole-scene template;
- generalize concepts and skills compositionally;
- detect contradictions and ask one minimal critical question;
- preserve unknown terms for review rather than silently deleting them;
- author a coherent, editable scene with measurable constraints.

### C6 — Edit and repair
User asks to change one feature in an already accepted scene while preserving all unrelated geometry.
Pass conditions:
- identify exact target project/object/component;
- checkpoint before mutation;
- modify only the requested feature using typed commands;
- prove protected components remain unchanged;
- pass mixed scene/geometry validation and undo/redo checks;
- save/reopen without regression.

## Execution and acceptance protocol

Each capstone must emit a trace containing:
- original prompt and normalized interpretation;
- explicit requirements, inferred defaults, unresolved terms and confidence;
- scene/object/component IDs and dependency graph;
- selected skills, methods and reasons;
- exact typed command names, arguments, results and target project/model;
- before/after geometry and scene audit reports;
- repair attempts and final audit;
- save and reopen/round-trip evidence;
- 14-view visual evidence and human review status.

Automated acceptance must fail closed if any required evidence is absent. A plan-only result is `needs_authoring`, not `completed`. Missing skills are blockers. Unbound spatial relations are input blockers. Geometry, persistence or visual failures are blockers. A human approval must never be inferred from a technical score.

## Release criteria

Training is graduated only when:
- all C1–C6 scenarios pass on the same candidate HEAD;
- at least 95% of held-out language cases preserve explicit entities and constraints;
- zero critical violations: wrong scene class, lost explicit object, broken hard constraint, guessed relation endpoint, placeholder substitution, untyped mutation or false completion;
- every generated scene passes topology/scene graph/persistence checks;
- at least 14 views are captured for each capstone and all visual blockers are resolved;
- at least one edit/repair cycle proves non-destructive preservation;
- regression, browser geometry fixture, natural-language smoke and Pages deployment pass on the exact same SHA;
- Android narrow-screen smoke and human visual acceptance are recorded;
- the central memory repository records exact SHAs, run IDs, evidence, remaining blockers and next action.

A green unit-test suite alone does not graduate the Modeler.


## Implementation checkpoint — typed scene authoring skills

Status: initial scene authoring execution is implemented; graduation remains incomplete.

### Registered skills now implemented
- `architecture.shell`: library room shell, floor, wall panels, entrance opening and window assemblies.
- `interior.layout`: reading room composition and circulation layout.
- `furniture.authoring`: indexed-mesh bookcases, shelves, desks and chairs with distinct stable mesh identities.
- `lighting.authoring`: authored lamp posts/fixtures as scene geometry; physically evaluated lighting remains a visual acceptance task.
- `low-rise.architecture`: four distinct one-storey courtyard houses with roof assemblies and door openings.
- `landscape.authoring` / `environment.layout`: courtyard ground, paths, trees, benches, street fixtures and fence.
- `medieval.architecture` / `worldbuilding.layout`: distinct tavern, smithy and residential buildings, square, roads, river and bridge.
- `spatial-layout`: binds source/target entities from local phrase grammar and checks supported RPG relations against the selected layout before authoring.

### Execution path
- `worldforge-scene-authoring-skills.mjs` compiles a semantic work order into indexed meshes plus `SCENE.OBJECT.CREATE`, `GEOMETRY.CREATE_MESH` and `SCENE.COMPONENT.ATTACH` commands.
- Every command is checked against the canonical command database test suite.
- `worldforge-scene-authoring-runner.mjs` executes sequentially through the existing typed command center, stops on the first failure, verifies exact mesh receipts, then requires `SCENE.INSPECT` and `AUDIT.GEOMETRY` evidence.
- The Production Agent routes recognized library/courtyard/RPG prompts into this skill compiler. The Modeler UI executes the resulting commands only in an empty project; it refuses to append into a non-empty active project to preserve accepted work.
- Successful geometry is labelled as awaiting visual review; save receipt and human visual approval remain separate. The runner never claims graduation.

### Current boundaries
- Supported authored scene compilers: library interior, one-storey residential courtyard and RPG village.
- Unsupported concepts or spatial relation types fail closed with zero commands; no generic primitive fallback is allowed.
- Initial scene layouts are authored domain skills, not a claim of unrestricted Blender-level scene synthesis. C5 held-out mixed-domain generalization is still outstanding.
- Physical light simulation, UV/material quality, collision/navigation, full topology acceptance, 14-view capture, save/reopen round-trip and Android/human visual acceptance are not yet proven by this implementation.
- No live browser scene has been generated in this development turn; the code path and test fixtures are being validated on the PR branch.



### Live browser execution checkpoint
- Playwright executed the library scene skill through the real WorldForge command center in a disposable project.
- 164 indexed meshes were created; scene graph inspection and live geometry audit both passed.
- Evidence: Geometry Fixture #52007639841 on HEAD `c23ddbfa3fd9a448511577fb1c53384b258fdb03`.
- Latest code HEAD `fd31137f3c1c1bea682543157ab9e5965ed9f7a4`: Modeler tests #52007788812 PASS (527/527); Geometry Fixture #52007788831 is still running.
- This is a technical browser acceptance for one library scene, not visual/human acceptance or graduation. No MAIN project checkpoint was written.
