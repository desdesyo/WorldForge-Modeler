# Reference-driven WorldForge authoring plan

All stages are driven through the typed run_modeler_command bridge. The plan is stored in the active model's project metadata and survives project save/load.

## Commands

- AUTHORING.REFERENCES.LIST: returns saved reference IDs and safe metadata (without exposing image blobs), so a caller can select exact IDs for the plan.
- AUTHORING.PLAN.CREATE: requires 2–20 reference IDs already saved in the local reference library. Each image is hashed with SHA-256. The plan records filename, MIME type, byte size, content hash, source URL/title when available, intended use, and provenance (user-uploaded or url-import). Unknown licenses remain explicitly unspecified; no source or license is invented.
- AUTHORING.PLAN.INSPECT: reports the current stage, completed stages, provenance, and append-only receipts.
- AUTHORING.STAGE.COMPLETE: advances exactly one stage in order. It cannot skip or repeat a stage.

## Ordered stages

1. References — requires an explicit browser confirmation that the saved references and their provenance were reviewed.
2. Blockout — records a fingerprint, mesh count, vertex count and triangle count for the current visible model.
3. Primary forms — requires a new geometry fingerprint.
4. Details and materials — requires another new geometry fingerprint.
5. Technical review — runs a live audit over every visible mesh, checking finite positions and valid, non-empty triangle indices.
6. Visual review — requires a separate explicit browser confirmation.

Human gates use window.confirm; a headless agent cannot silently self-approve. Every completed stage adds a receipt. Receipts are retained in model metadata and include geometry/audit evidence where applicable.

## Evidence invalidation

If geometry or material changes after technical review, the technical and visual receipts are removed. Earlier authoring-stage receipts remain as historical checkpoints; the plan returns to technical review after the changed model is re-audited.

## Limits (not yet production-complete)

- Reference content hashing is implemented, but automatic license discovery, EXIF parsing, image segmentation, camera calibration, dimensional measurement and multi-view reconstruction are not.
- The technical gate currently checks finite vertex positions and valid triangle indices. It is not a full manifold, self-intersection, thickness, collision, UV or material audit.
- Geometry stage receipts fingerprint visible mesh names, local vertex/index buffers and world transforms; they do not yet create a full immutable geometry snapshot or provide a visual diff.
- Human approval is a browser confirmation gate, not a cryptographic identity signature.
- Final runtime export/round-trip and artistic similarity scoring remain separate workflow tasks.

The command plan is a real orchestration gate, not a geometry generator. If a required modeling operation has no typed command handler, the agent must stop rather than edit Babylon.js geometry directly.

## Applied symmetry command

- `GEOMETRY.MIRROR_APPLY` builds one indexed result from a half-mesh and its reflection across local X/Y/Z. Vertices within the seam tolerance are shared; reflected triangle winding is reversed; UV0 and vertex colors are copied; normals are recomputed. The original source is preserved but hidden. The operation rejects inputs without at least two seam vertices and enforces a triangle budget.
- This is appropriate for a symmetric knife body/blade assembled as a half-mesh. It does not infer a seam from arbitrary open geometry or automatically repair mismatched seam loops. The source must already have matching boundary vertices on the mirror plane.
