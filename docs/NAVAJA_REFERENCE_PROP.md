# Navaja Negra — independent game-prop project

Status: **generated and technically verified** in the independent WorldForge command bridge. The shared-project entry and GLB are merged into MAIN. The Pages deployment is being verified.

## Project identity and isolation

- Project ID: `knife-01`
- Display name: `Navaja Negra — game prop`
- Target: non-functional, render-only game asset.
- Source references: `CSS-Bot-Community/logs/playside.png` and `CSS-Bot-Community/logs/backside.png`.
- TEC-9 R4 assets/checkpoints are not used or modified.
- Legacy `worldforge-hunting-knife.mjs` is not used.
- All geometry changes are executed by registered typed WorldForge commands through the command-only workspace facade.

## Current authored asset

- 13 mesh components.
- 518 vertices and 968 triangles in the inspected mesh inventory.
- Dark rounded handle body, brushed-metal decorative side plates, warm-alloy collar, three colored iridescent inlay sections, and circular ornamental medallions on both sides.
- Rounded, blunt display silhouette; no functional opening, locking, sharpening, or manufacturing features.
- PBR materials are assigned through typed geometry commands.

## Verification evidence

- GitHub Actions independent bridge run: [run #10](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48564222094).
- The bridge confirms `projectId: knife-01`, `status: passed`, `geometryAudit.passed: true`, and `protectedR4Touched: false`.
- Front, reverse and three-quarter PNG renders are retained with the project.
- A valid GLB is exported and published to `engine/v2/generated/worldforge-projects/knife-01/model.glb`.
- Project metadata and version 1 are published in the shared modeler library.
- The modeler test workflow passed on the code commit immediately before the generated-asset publication commit.

## Visual quality boundary

This is a **stylized first-pass game prop**, not a certified exact reconstruction of the two photos or a photoreal production asset. The command bridge's current acceptance gate is technical geometry validity, render capture, valid GLB export and project isolation. A manual side-by-side reference similarity review and any further high-poly detailing remain separate visual-polish work; they are not falsely marked complete.

## Shared project files

- `engine/v2/generated/worldforge-projects/knife-01/model.glb`
- `engine/v2/generated/worldforge-projects/knife-01/metadata.json`
- `engine/v2/generated/worldforge-projects/knife-01/versions/v0001.glb`
- `engine/v2/generated/worldforge-projects/knife-01/renders/front.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/reverse.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/three-quarter.png`

The MAIN modeler catalog reads from this repository's `main` branch. The project is registered in the MAIN shared-project catalog and opens through the modeler link after the Pages deployment completes.
