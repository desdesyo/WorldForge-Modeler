# WorldForge scene authoring skills

## Purpose

This layer turns recognized scene briefs into editable WorldForge geometry using the existing typed command center. It is not a Babylon-side shortcut and it does not treat a semantic outline as a finished scene.

## Supported scene domains

| Skill family | Current authoring result |
|---|---|
| Library / interior | Room floor and walls, door opening, window assemblies, bookcases, shelves, books, desks, chairs and lamp fixtures |
| Residential courtyard | Four distinct single-storey buildings, pitched roofs, paths, lawn, trees, benches, streetlights and fence |
| RPG village | Distinct tavern and smithy architecture, houses, central square, road network, river, banks, bridge, trees and street furniture |

## Data flow

1. `interpretWorldForgeDescription` recognizes Russian/English concepts, inflection and gamer vocabulary.
2. Spatial grammar binds the nearest explicit source and target mentions around a relation cue. Missing endpoints stay unresolved.
3. The graduation work order checks required registered skills and hard constraints.
4. `compileWorldForgeSceneAuthoringPlan` builds indexed mesh payloads and scene object/component commands.
5. The canonical command validator is exercised in regression tests.
6. `executeWorldForgeSceneAuthoringPlan` sends commands in bounded `BATCH.RUN` groups to the existing command center, checks each nested mesh receipt and stops on the first error.
7. Scene graph inspection and live geometry audit must both pass before the result is reported as authored.

## Safety and preservation

- No raw Babylon mutation, arbitrary code execution, or procedural primitive fallback.
- Each mesh is created by `GEOMETRY.CREATE_MESH`; scene hierarchy uses `SCENE.OBJECT.CREATE` and `SCENE.COMPONENT.ATTACH`.
- A non-empty active project is never overwritten or used as the target for a new scene request.
- Unsupported concepts or spatial relations return a blocked plan with no commands.
- A successful authoring run is only `authored-awaiting-visual-review`. It is not graduated until visual, persistence, round-trip, 14-view and human acceptance evidence exists.

## Known limitations

- The current layout skills cover three scene families; they are not yet general-purpose arbitrary architecture or world-generation systems.
- Lamp fixtures are geometry; no physically based light rig or photometric evaluation is claimed.
- Visual style matching, UV quality, collision/navigation, terrain sculpting, advanced openings, multi-storey constraints beyond the one-storey courtyard, and C5 held-out mixed-domain generalization remain future work.


## Live browser fixture evidence

- The disposable Playwright fixture executed the library authoring plan through the actual browser command center.
- It created 164 indexed meshes, then passed live `SCENE.INSPECT` and `AUDIT.GEOMETRY` checks.
- Fixture run: WorldForge Geometry Fixture #52007639841 on commit `c23ddbfa3fd9a448511577fb1c53384b258fdb03`.
- The fixture project is disposable and no MAIN project checkpoint is written. The run does not include human visual approval or full graduation acceptance.
