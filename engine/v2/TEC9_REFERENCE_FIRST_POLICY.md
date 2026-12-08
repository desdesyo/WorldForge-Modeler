# TEC-9 reference-first workflow lock

Policy version: 1.0.0  
Applies to model IDs matching `tec9`, `tec-9` or `tec_9`.  
The policy is enforced by the command engine and MFG save/acceptance gates, not by a prompt.

## Quality authority

- Real TEC-9 photo references are the only visual shape authority.
- R4 is an editable starting mesh only. It is not a target, visual standard or comparison baseline.
- R3 is not part of this workflow.
- Technical mesh checks remain necessary, but they cannot substitute for matching the photographs.

## Required command sequence

1. Import both verified profile views with `MFG.REFERENCE.IMPORT`:
   - `tec9-original-left`
   - `tec9-original-right`
2. Confirm both with `MFG.REFERENCE.CONFIRM`. A generic count of two unrelated images is not sufficient.
3. Run `REFERENCE.ANALYZE`. Supply at least three concrete visual landmarks for each profile view. The command records the per-view observations and rejects empty/placeholder evidence.
4. Run `REFERENCE.ALIGN`. Supply a measured reference length in millimetres and a unique length/height/width to x/y/z axis mapping.
5. Geometry-changing commands are blocked until analysis and alignment belong to the active TEC-9 model.
6. Before saving Blockout, run `REFERENCE.VERIFY` with scope `blockout`; both profile views need separate review notes.
7. Before saving High Poly, run `REFERENCE.VERIFY` with scope `high-poly`; the saved Blockout must retain its own matching review.
8. After technical audits and GLB round-trip, run `REFERENCE.VERIFY` with scope `final`. Final acceptance checks that the review's geometry fingerprint still matches the active mesh.

## Fail-closed behavior

- Importing/replacing either reference invalidates reference analysis, alignment and all visual approvals.
- Geometry changes alter the geometry fingerprint. A prior verification cannot authorize saving or acceptance of the changed geometry.
- Blockout and High Poly snapshots carry the fingerprint of the exact reviewed mesh.
- Manual sculpting and live modifier controls are subject to the same analysis/alignment prerequisite.
- The policy is applied only to TEC-9 projects; unrelated modeler projects keep their existing workflows.

## Scope and current limitation

`REFERENCE.ANALYZE` stores structured visual observations supplied from the photographs; it does not itself run a semantic computer-vision model. `REFERENCE.VERIFY` is an explicit view-by-view visual approval gate tied to the exact geometry fingerprint; it does not yet calculate an automatic pixel/silhouette similarity percentage.

The next suitable command is `REFERENCE.SILHOUETTE.CHECK`: connect the existing Reference Critic to calibrated left/right model captures, compare normalized silhouettes against the corresponding photos, report IoU and mismatch regions, and fail closed when capture, background segmentation or view registration is unreliable. Do not treat a silhouette score as proof of small-part or material accuracy.
