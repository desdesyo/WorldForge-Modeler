# WorldForge Command Database v2.8

The modeler exposes a stable typed command API. Agents send structured commands; they do not improvise UI clicks, button coordinates, or undocumented parameters.

## Runtime entry point

`window.worldForgeCommandCenter` is mounted when `engine/v2/worldforge-reference.html` opens.

- `help()` returns all templates and capability states.
- `template(idOrCommand)` returns a detached template.
- `catalog(modelId)` returns the semantic component catalog.
- `execute(command)` validates and runs a typed command.
- `listParts()` and `listGroups()` inspect the active model's semantic index.
- `history()` returns the last 200 commands for the active model.

The command database schema is `solo.worldforge.command/v1`. Per-model semantic manifests are persisted in browser storage under `worldforge-command-manifest:<modelId>`; the manifest stores part IDs, exact mesh names, aliases, groups, coordinate frame, revision and update time. It does not replace the source model or its geometry.

## Coordinate contract

- Each model has a persisted right-handed coordinate frame. New projects default to +X right, +Y up, +Z forward; units default to metres. TEC-9 R4 declares +Z right, +Y up, -X forward.\n- `space:"model"` interprets coordinates in that model frame and converts them into the mesh local axes. `space:"local"` passes raw local XYZ. `space:"world"` supports translation only until a parent-aware matrix adapter is available.
- `TRANSFORM.APPLY.position` is XYZ in the requested model/local/world space.\n- Model-space rotations are composed around the declared right/up/forward basis; model-space scale factors are mapped to the matching local axes.
- `rotationDeg` is Euler XYZ in degrees.
- `scale` is a dimensionless XYZ multiplier.
- `mode:absolute` sets values; `mode:relative` adds translation/rotation and multiplies scale.
- World-space translation uses the node's absolute position. World-space rotation/scale are deliberately blocked until a parent-aware matrix adapter is available.
- Region deformation bounds, sphere radii, bevel width and falloff are model-space distances.

## Command families

| Family | Commands | Purpose |
|---|---|---|
| Model | `MODEL.INSPECT` | Model and mesh inventory, dimensions, transforms, materials |
| Autopilot | `AUTOPILOT.INSPECT`, `AUTOPILOT.RUN_CURRENT_STAGE` | Read confirmed stage evidence; execute only the first incomplete/allowed MFG stage and verify its evidence |
| Semantic parts | `PART.CATALOG`, `PART.LIST`, `PART.BIND`, `PART.SELECT` | Stable names and aliases independent of transient UI selection |
| Groups | `GROUP.BIND`, `GROUP.SELECT` | Named assemblies and multi-part targeting |
| Transform | `TRANSFORM.APPLY` | Exact position, rotation and scale |
| Geometry | `GEOMETRY.SDF_REMESH`, `GEOMETRY.VOXEL_REMESH`, `GEOMETRY.REMESH`, `GEOMETRY.BOOLEAN`, `GEOMETRY.SEPARATE`, `GEOMETRY.SPLIT`, `GEOMETRY.JOIN`, `GEOMETRY.BRIDGE_LOOPS`, `GEOMETRY.EXTRUDE`, `GEOMETRY.INSET`, `GEOMETRY.BEVEL`, `GEOMETRY.DECIMATE`, `GEOMETRY.SDF_REMESH`, `GEOMETRY.VOXEL_REMESH`, `GEOMETRY.BEVEL`, `GEOMETRY.SUBDIVIDE`, `GEOMETRY.MIRROR`, `GEOMETRY.ARRAY`, `GEOMETRY.DEFORM`, `GEOMETRY.STACK.*` | Reversible live geometry operations, inspect/apply/discard/refresh |
| Materials | `MATERIAL.ASSIGN` | PBR Base Color, Roughness and Metallic |
| Inspection | `INSPECT.COMPONENT`, `INSPECT.GROUP`, `VIEW.FRAME`, `AUDIT.GEOMETRY` | Measure, frame and audit the target |
| Batch | `BATCH.RUN` | Ordered group of prevalidated commands; stops on first error |

## Mandatory MFG autopilot

- `AUTOPILOT.INSPECT` is read-only. It reports the first incomplete stage, confirmed checks, pending checks, and the exact allowed action.
- `AUTOPILOT.RUN_CURRENT_STAGE` accepts no stage/action override. It resolves the stage from the active model's verified evidence, runs exactly that stage's registered action, and only counts it when the stage's evidence check becomes true.
- A failed action, missing user confirmation, unchanged stage evidence, or ambiguous current stage stops execution. No later stage or substitute action is attempted.
- Stage order and evidence requirements come from `worldforge-autopilot.mjs` and `worldforge-modeling-pipeline.mjs`; this command does not create its own parallel checklist.

## Semantic part binding

A part ID is stable and independent of a mesh's generated name. A binding requires an exact existing `meshName`; fuzzy matching is forbidden. If a target is missing or ambiguous, the command fails and asks for an exact binding.

Example:
```js
await worldForgeCommandCenter.execute({
  op: "PART.BIND",
  partId: "barrel",
  meshName: "TEC9_Barrel_Main",
  label: "Ствол",
  aliases: ["ствол", "barrel"],
  group: "upper-assembly"
});
```

The TEC-9 catalog includes receiver, barrel, muzzle, front sight, rear sight, bolt, frame, grip, magazine well, magazine, trigger, trigger guard and safety. It also defines sights, upper assembly, controls and lower assembly groups. The catalog is a semantic checklist; it never guesses which mesh represents a part.

## Exact spatial transform

```js
await worldForgeCommandCenter.execute({
  op: "TRANSFORM.APPLY",
  target: "barrel",
  space: "local",
  mode: "absolute",
  position: { x: 0.0, y: 0.0, z: 0.12 },
  rotationDeg: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 }
});
```

## Localized geometry deformation

The deformation command acts only on vertices inside a declared region. In model space, box/sphere masks, translation vectors and scale axes are converted through the model coordinate frame. Mask rotation currently requires `space:"local"`. It supports box and sphere masks and translate, scale or rotate operations. Falloff is a smoothstep ramp measured inward from the region boundary. A zero falloff gives a hard selection boundary. The operation remains in the live modifier stack until explicitly applied; discard restores the original mesh.

```js
await worldForgeCommandCenter.execute({
  op: "GEOMETRY.DEFORM",
  target: "receiver",
  deformMode: "translate",
  region: {
    shape: "box",
    min: { x: -0.2, y: 0.0, z: -0.1 },
    max: { x:  0.2, y: 0.4, z:  0.1 }
  },
  vector: { x: 0, y: 0.02, z: 0 },
  pivot: { x: 0, y: 0, z: 0 },
  falloff: 0.03
});
```

For `scale`, vector components are scale factors (1 means unchanged). For `rotate`, vector components are degrees around local X/Y/Z about the pivot.

### Modifier stack controls

- `GEOMETRY.STACK.INSPECT` reads current source, modifier order and preview triangle count.
- `GEOMETRY.STACK.APPLY` commits the current stack to its source mesh.
- `GEOMETRY.STACK.DISCARD` restores the source mesh without applying the preview.
- `GEOMETRY.STACK.REFRESH` rebuilds the preview from the current source geometry.

## Materials

```js
await worldForgeCommandCenter.execute({
  op: "MATERIAL.ASSIGN",
  target: "grip",
  name: "matte-polymer",
  baseColor: "#25282b",
  roughness: 0.72,
  metallic: 0.12
});
```

A material change invalidates dependent bake/PBR/visual evidence. It does not silently claim that the new material was baked or audited.

## Groups and batches

```js
await worldForgeCommandCenter.execute({
  op: "GROUP.BIND",
  groupId: "upper-assembly",
  label: "Верхняя сборка",
  parts: ["receiver", "bolt", "barrel", "muzzle"]
});
await worldForgeCommandCenter.execute({
  op: "BATCH.RUN",
  commands: [
    { op: "PART.SELECT", target: "receiver" },
    { op: "INSPECT.COMPONENT", target: "receiver" },
    { op: "VIEW.FRAME", target: "receiver" }
  ]
});
```

Batch execution is ordered, prevalidated, and stops on the first failure. Results report completed commands and the index of the failed command. It is not advertised as an atomic database transaction.

## Safety and evidence rules

1. Unknown commands, unknown parameters that fail validation, missing targets and ambiguous names must stop rather than guess.
2. Geometry edits are allowed only during Blockout or High Poly for blocking hard-surface workflows.
3. All geometry commands use the live non-destructive modifier stack until the user/agent explicitly applies it.
4. Any geometry change invalidates dependent snapshots, low-poly, topology, UV, bake, PBR, final audit and visual approval.
5. Material changes invalidate bake/PBR/final visual evidence.
6. Unsupported operations are listed as blocked; they are never simulated by a different tool.
7. Each capability has an explicit status in `WORLDFORGE_COMMAND_CAPABILITIES`.

## Explicitly not yet implemented

- Boolean CSG and robust remeshing.
- Arbitrary sculpt brushes, curvature-constrained smoothing, edge-loop slide, inset/extrude and topology-aware retopology.
- Per-polygon material masks and full texture-layer painting through this command API.
- Parent-aware world rotation and scale.
- Automated render capture with retained image evidence.
- Fully atomic undo/redo across heterogeneous command batches.

Add a capability only when its operation, parameter validation, rollback behavior and tests exist. A template alone is not proof of implementation.

## Verified TEC-9 R4 semantic map

The preserved project `tec9-r4-authored-independent-v2` was opened through the direct bridge in read-only mode. The command system resolved 26 existing semantic components and 8 named assembly groups. The bindings and aliases are stored in that project's metadata; the GLB geometry was not rewritten during this setup.

The catalog deliberately reports three expected-but-unbound components: a separate barrel mesh, a separate bolt mesh and a separate magazine-well mesh. They are not falsely aliased to the front shroud, receiver or magazine. `PART.CATALOG` returns the active model coordinate frame, bound part count and `missingExpectedParts` list.


## Separate, Split and Join

- `GEOMETRY.SEPARATE` extracts all vertex-connected face components from one indexed triangle mesh into separate result meshes. It uses shared vertex indices as connectivity, compacts each component's vertex buffers, and preserves UV0, normals, vertex colors and source material-group indices where present. It refuses a single-component input and enforces component/triangle budgets.
- `GEOMETRY.SPLIT` requires explicit triangle `faceIndices`. It creates a selected-faces mesh and a remainder mesh; it refuses an empty selection, out-of-range indices or a selection that consumes every face. Both outputs are compacted and retain available vertex attributes.
- `GEOMETRY.JOIN` accepts either a named group or an explicit `targets` array with at least two mesh names. The current implementation requires all source meshes to share the same parent and exact position/rotation/scale; it refuses incompatible transforms rather than silently misaligning geometry. It concatenates indexed geometry, preserves UV0/normals/colors when every source has the attribute, and remaps material assignments into output submeshes.
- All three operations keep original meshes in the scene as hidden source records and create new visible result meshes. They invalidate derived MFG evidence. They are geometry-stage gated and run only on Blockout/High Poly.
- Connectivity is currently index-based: coincident but unwelded vertices do not connect until `GEOMETRY.WELD` is run. Operations are triangle-mesh based; polygon/ngon topology is not represented by this command API.

Example:
```js
await worldForgeCommandCenter.execute({
  op: "GEOMETRY.SEPARATE",
  target: "combined_mesh",
  maxComponents: 256
});
await worldForgeCommandCenter.execute({
  op: "GEOMETRY.SPLIT",
  target: "combined_mesh",
  faceIndices: [0, 3, 7]
});
await worldForgeCommandCenter.execute({
  op: "GEOMETRY.JOIN",
  targets: ["receiver_shell", "receiver_cover"]
});
```

## Weld and Fill Holes

- `GEOMETRY.WELD` merges vertices within a positive model-space tolerance using a spatial hash and deterministic union-find. UV seams and material seams are protected by default. Degenerate faces created by welding are removed and counted; duplicate triangles are removed. Source mesh remains preserved/hidden and a separate result is created.
- `GEOMETRY.FILL_HOLES` requires an explicit detected boundary loop. The current cap strategy is planar polygon ear clipping; a scale-relative planarity tolerance rejects warped boundaries instead of creating a misleading flat cap. Only the selected loop is filled; other open loops remain reported.
- Both commands enforce triangle budgets, validate arguments through the typed database, create a separate result mesh, and report topology. They do not silently repair unselected holes.


## Acceptance evidence

The isolated browser fixture exercises fourteen typed operations on a disposable GLB, writes a JSON command report and a PNG render, and captures a fourteen-view contact sheet. Technical command success is reported separately from visual QA: the current contact sheet is generated, but structural blockers on Quad Remesh, live Bevel and Extrude remain open for review. The fixture never edits TEC-9 R4 or writes the main checkpoint.


### Multi-face Inset

`GEOMETRY.INSET` accepts one or more unique triangle indices in `faceIndices`. The typed command validator no longer restricts the operation to one triangle. Duplicate indices are rejected before execution; the geometry backend performs per-face width clamping and closed-manifold verification.


## Stable Scene Graph and Structural Transactions

The scene document is project-scoped and stores stable object IDs, parent links, local transforms (rotation in degrees), component IDs, exact mesh references and directed dependencies. Parent and dependency cycles, duplicate IDs, dangling references and inconsistent ownership are rejected.

Available typed commands:

- SCENE.INSPECT
- SCENE.OBJECT.CREATE, RENAME, REPARENT, TRANSFORM, DELETE
- SCENE.COMPONENT.ATTACH, SCENE.COMPONENT.DETACH
- SCENE.DEPENDENCY.ADD, SCENE.DEPENDENCY.REMOVE
- SCENE.TRANSACTION.BEGIN, COMMIT, ROLLBACK
- SCENE.UNDO, SCENE.REDO

Mesh components attach only to an existing mesh resolved by one exact, unique name. No primitive, procedural mesh or fallback geometry is created. Empty scene objects are TransformNodes and contain no placeholder geometry. Deletion is fail-closed: objects with children, components or dependency references must be cleaned up first.

Scene transactions are atomic for scene-document operations and collapse the whole committed group into one Undo entry. The bounded history is stored with the per-model scene document in checkpoint metadata. A new edit after Undo clears the redo branch. Revision numbers remain monotonic.

Important scope limit: this is structural scene history, not yet a universal undo journal for geometry-buffer mutations, modifier application, sculpt strokes, material painting or heterogeneous BATCH.RUN. Those operations must not be advertised as covered by SCENE.UNDO/REDO until their own transaction adapters are integrated and tested.


## Bevel UV0 and material submeshes

GEOMETRY.BEVEL preserves continuous UV0: source face patches use barycentric UV interpolation, edge strips interpolate between both adjacent face UV coordinates, and vertex caps use the average UV of their boundary ring. If a welded output position would require two different UV values (a discontinuous seam), the operation fails closed with an explicit seam error rather than silently corrupting the UV layout. Split-vertex seam support remains a known limitation.

Source face material indices are read from Babylon SubMeshes and retained on face patches. Generated bevel strips inherit the first adjacent face material; caps use the most frequent incident face material with a stable lowest-index tie break. An optional non-negative GEOMETRY.BEVEL bevelMaterialIndex overrides generated bevel/cap material assignment and must refer to an existing source MultiMaterial slot. The live preview and Apply rebuild Babylon SubMeshes from the resulting per-face material groups.
