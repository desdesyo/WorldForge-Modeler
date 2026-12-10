# Navaja reference prop — independent project

Status: reference/project specification prepared; geometry execution pending a successful independent bridge run.

## Isolation
- Project ID: `knife-01`
- Project name: `Navaja Negra — game prop`
- Target: non-functional, render-only game asset.
- Use the two supplied repository references: `logs/playside.png` (front) and `logs/backside.png` (reverse).
- Do not load, copy, modify, or derive from any TEC-9 R4 project or checkpoint.
- Do not use the legacy `worldforge-hunting-knife.mjs` direct Babylon generator.
- All scene changes must pass through registered typed WorldForge commands.

## Visual direction
- Match the two-view silhouette and visual identity as a game prop, not as a fabrication design.
- Dark, near-black textured handle appearance.
- Decorative metallic side plates with circular inset details.
- Iridescent red / amber / blue finish as a visual material treatment.
- Keep the reverse side visually consistent with the front while preserving the distinct reference-side details.
- Use rounded, display-safe edges and omit functional opening, locking, sharpening, or manufacturing details.

## Required command-only workflow
1. Start an empty independent project using `PROJECT.CREATE`.
2. Verify the workspace is empty with `MODEL.INSPECT`.
3. Build only a non-functional display prop using commands whose capability status is `implemented`.
4. Apply decorative PBR materials through typed material commands.
5. Run geometry audit and capture front/reverse/three-quarter renders.
6. Save the project and export a GLB from the modeler-owned workspace.
7. Confirm the protected TEC-9 R4 project and its files are unchanged.

## Acceptance gates
- The project ID is exactly `knife-01`.
- The independent bridge confirms no pre-existing active model at startup.
- Every mutation is a registered typed command; unknown or unsupported commands stop the run.
- No TEC-9 R4 assets are read as modeling input or overwritten.
- A valid GLB, render evidence, inspection report, and command log are produced.
- Do not mark the model complete until the bridge run and visual review pass.

## Current limitation
The bridge is present on `feature/independent-command-bridge`, but its manual workflow must be run and its output inspected before any model can honestly be reported as created. A committed specification is not model geometry or a successful build.
