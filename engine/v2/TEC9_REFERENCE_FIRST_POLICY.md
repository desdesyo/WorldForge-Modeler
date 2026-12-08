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
6. Before saving Blockout, run `REFERENCE.SILHOUETTE.CHECK` with scope `blockout`. The modeler captures both calibrated orthographic profiles, computes normalized silhouette IoU and produces a red/cyan mismatch map. Both views must score at least 72%.
7. After a passing automated check, run `REFERENCE.VERIFY` with scope `blockout`; both profile views need separate manual review notes.
8. Before saving High Poly, repeat `REFERENCE.SILHOUETTE.CHECK` and `REFERENCE.VERIFY` with scope `high-poly`; the saved Blockout must retain its own matching review.
9. After technical audits and GLB round-trip, repeat both commands with scope `final`. Final acceptance checks that automated and manual reviews share the fingerprint of the active mesh.

## Fail-closed behavior

- Importing/replacing either reference invalidates reference analysis, alignment and all visual approvals.
- Geometry changes alter the geometry fingerprint. A prior automated silhouette check or manual verification cannot authorize saving or acceptance of the changed geometry.
- Blockout, High Poly and final acceptance fail closed unless both profile IoU scores are at least 72% and the user separately confirms the two-view review.
- Blockout and High Poly snapshots carry the fingerprint of the exact reviewed mesh.
- Manual sculpting and live modifier controls are subject to the same analysis/alignment prerequisite.
- The policy is applied only to TEC-9 projects; unrelated modeler projects keep their existing workflows.

## Scope and current limitation

`REFERENCE.ANALYZE` stores structured visual observations supplied from the photographs; it does not itself run semantic computer vision. `REFERENCE.SILHOUETTE.CHECK` performs deterministic foreground segmentation and normalized silhouette IoU for two orthographic side views. It requires readable image pixels (same-origin/CORS-enabled sources), a clean contrasting background and canonical X/Y/Z alignment. The 72% threshold is a geometric screening gate, not proof of semantic correctness or small-part accuracy. `REFERENCE.VERIFY` remains a separate explicit human review tied to the same geometry fingerprint.

Do not treat a silhouette score as proof of small-part or material accuracy. If a reference host blocks pixel access through CORS, the comparison stops without approval; use locally uploaded reference images from a readable origin.
