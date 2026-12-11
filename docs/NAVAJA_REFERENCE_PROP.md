# Navaja Negra — independent reference-driven game prop

Status: **v2 is published to MAIN and technically verified**. Visual acceptance is still pending.

## Project identity and versions

- Project ID / model ID: `knife-01`
- Display name: `Navaja Negra — game prop`
- Version 1 remains preserved at `versions/v0001.glb`.
- Version 2 is the current shared model and is preserved at `versions/v0002.glb`.
- The shared project index points to the latest `model.glb` and reports version 5.
- TEC-9 R4 assets/checkpoints are not used or modified.

## Reference basis

The two source photos are:
- `desdesyo/CSS-Bot-Community/logs/playside.png`
- `desdesyo/CSS-Bot-Community/logs/backside.png`

They show opposite sides of the same display prop: a dark textured grip with sculpted metal side plates and fasteners, and a broad iridescent blade with ruby, amber and cobalt colour regions. The hidden geometry remains inferred from the two views.

## v2 technical evidence

- Created through typed WorldForge geometry commands in the blue Modeler command bridge.
- 16 mesh components in the exported model.
- Live geometry audit passed; GLB export and front/reverse/three-quarter render capture passed.
- Independent command bridge run: [run #10](https://github.com/desdesyo/WorldForge-Modeler/actions/runs/48583565141).
- Generated version 2 publication was merged to MAIN in PR [#2](https://github.com/desdesyo/WorldForge-Modeler/pull/2).
- `protectedR4Touched: false`; `geometryChangedOnlyThroughTypedCommands: true`.

## Visual quality boundary

This is a **technical v5 candidate**, not yet a visually accepted or photoreal production asset. The stored 360×360 renders show both faces and an oblique view with the revised handle plates and blade colour transition. They still do not establish photoreal quality or final visual acceptance. A side-by-side human review against both original photos, including close-ups and an edge view, remains required. Further changes must use typed WorldForge commands and create a new version; do not overwrite v1–v5 history.

## Shared project files

- `engine/v2/generated/worldforge-projects/knife-01/model.glb`
- `engine/v2/generated/worldforge-projects/knife-01/metadata.json`
- `engine/v2/generated/worldforge-projects/knife-01/versions/v0001.glb`
- `engine/v2/generated/worldforge-projects/knife-01/versions/v0002.glb`
- `engine/v2/generated/worldforge-projects/knife-01/renders/front.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/reverse.png`
- `engine/v2/generated/worldforge-projects/knife-01/renders/three-quarter.png`
