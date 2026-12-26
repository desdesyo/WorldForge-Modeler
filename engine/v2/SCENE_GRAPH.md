# WorldForge Scene Graph

Schema: solo.worldforge.scene/v1

This document is per-project authoring structure. It is intentionally separate from geometry buffers: authored mesh data remains owned by the typed geometry command pipeline.

## Data model

- Objects have stable IDs, names, optional parent IDs, local transforms and component ID lists.
- Components have stable IDs and an owning object. Mesh components reference one exact existing mesh name; locator components are non-geometric.
- Dependencies are directed, typed edges between objects/components. Self-edges, missing endpoints and cycles are rejected.
- Object and component IDs share one namespace. Duplicate IDs, dangling parents, inconsistent component ownership and duplicate mesh attachments fail validation.
- Object rotation values are degrees. Scale components must be finite and non-zero.

## Typed commands

- SCENE.INSPECT
- SCENE.OBJECT.CREATE
- SCENE.OBJECT.RENAME
- SCENE.OBJECT.REPARENT
- SCENE.OBJECT.TRANSFORM
- SCENE.OBJECT.DELETE
- SCENE.COMPONENT.ATTACH
- SCENE.COMPONENT.DETACH
- SCENE.DEPENDENCY.ADD
- SCENE.DEPENDENCY.REMOVE
- SCENE.TRANSACTION.BEGIN
- SCENE.TRANSACTION.COMMIT
- SCENE.TRANSACTION.ROLLBACK
- SCENE.UNDO
- SCENE.REDO

Scene commands run through the same command center and remote bridge as other Modeler operations. A mesh can be attached only if exactly one mesh with the requested name exists in the active project. No geometry is synthesized or copied by the scene graph layer.

## Transactions and history

A transaction is project-scoped and identified by a caller-supplied transactionId. SCENE commands applied between BEGIN and COMMIT update the live scene draft but do not enter history individually. COMMIT validates the whole document and creates one Undo entry. ROLLBACK restores the pre-transaction scene. Invalid operations do not change the draft.

Outside an explicit transaction, each successful scene command is one history entry. Undo and Redo move between validated snapshots, incrementing the revision monotonically. A new edit after Undo clears the redo branch. History is bounded to 50 entries and is serialized with sceneDocument in shared-project metadata. Saving while a scene transaction is open is refused.

## Runtime integration

The Modeler maps object records to Babylon TransformNodes. Existing authored meshes are parented to object nodes using their exact mesh references. Parent transforms affect attached geometry. Reparenting preserves the object's local transform. On shared-project import, stable scene nodes are reused when present in the GLB; otherwise they are reconstructed from the scene document.

## Scope boundary

This implementation provides scene structure and object-transform Undo/Redo. It does not yet provide universal Undo/Redo for arbitrary geometry-buffer operations, live modifier application, sculpt strokes, material painting or heterogeneous BATCH.RUN. Those require command-specific reversible snapshots and a unified transaction adapter. Do not claim those operations are covered by SCENE.UNDO/REDO.
