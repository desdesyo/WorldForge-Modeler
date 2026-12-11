# Navaja Negra — independent reference-driven game prop

Status: **v5 is published to MAIN and technically verified**. Visual acceptance against the source photographs is still pending.

## Project identity and versions

- Project ID / model ID: `knife-01`
- Display name: `Navaja Negra — game prop`
- Versions v1–v5 are preserved in the version history; v5 is the current shared model.
- The shared project index, `model.glb`, metadata and versioned GLB point to v5.
- TEC-9 R4 assets/checkpoints were not used or modified.

## Reference basis

The two original user-provided source photos are:
- `desdesyo/CSS-Bot-Community/logs/playside.png`
- `desdesyo/CSS-Bot-Community/logs/backside.png`

They show opposite sides of the same display prop: a dark textured grip, sculpted satin-steel side plates and fasteners, and a broad iridescent blade with ruby, amber and cobalt regions. Hidden geometry is inferred from the two views.

## v5 technical evidence

- Authored through typed WorldForge geometry commands in the blue Modeler command bridge.
- Added solid, scalloped satin-steel side plates to both handle faces; each plate is a closed thin solid, not a zero-thickness surface.
- Corrected the reverse-side camera so the opposite face is shown with the handle/blade orientation mirrored as in the source photograph.
- Tightened framing and captured front, reverse and three-quarter views.
- Geometry audit passed; the saved semantic model contains 33 components and the exported audit reports 16 checked mesh records.
- GLB export: `engine/v2/generated/worldforge-projects/knife-01/versions/v0005.glb` (114,396 bytes).
- Source image provenance and SHA-256 hashes are stored in project metadata.
- TEC-9 protection check: `protectedR4Touched: false`; geometry changes were made only through typed commands.
- Build and browser command run: [Navaja v4 build run #48719402249](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48719402249).
- Regression tests and Pages deployment after documentation update: [tests #48719736003](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48719736003), [Pages #48719735882](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48719735882).

## Visual quality boundary

This is a **technical v5 candidate**, not yet a visually accepted or photoreal production asset. The stored 360×360 renders show both faces and an oblique view with the revised handle plates and blade colour transition. They do not establish photoreal quality or final visual acceptance. A side-by-side review against both original photos, including close-ups and an edge view, remains required. Further changes must use typed WorldForge commands and create a new version; do not overwrite v1–v5 history.

## Shared project files

- `engine/v2/generated/worldforge-projects/knife-01/model.glb`
- `engine/v2/generated/worldforge-projects/knife-01/metadata.json`
- `engine/v2/generated/worldforge-projects/knife-01/versions/v0001.glb` through `v0005.glb`
- `engine/v2/generated/worldforge-projects/knife-01/renders/front.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/reverse.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/three-quarter.png`
