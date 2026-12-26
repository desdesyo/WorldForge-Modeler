# WorldForge component selection

The blue Modeler viewport supports three component selection modes:

- **Vertex** selects the nearest vertex among the picked triangle's three vertices.
- **Edge** selects the nearest projected side of the picked triangle. The stored edge index is a triangle half-edge slot (`faceIndex * 3 + localEdgeSlot`), so it remains tied to the source mesh index buffer.
- **Face** selects the picked triangle index.

Click replaces the current selection. Shift-click adds an element; shift-clicking an already selected element toggles it off. Selection is limited to visible editable meshes in the active model session. Screen-space snapping is bounded to 18 CSS pixels.

Face selections can be passed directly to the existing typed `GEOMETRY.INSET` and `GEOMETRY.EXTRUDE` commands through `buildWorldForgeSelectionCommand`. The viewport exposes `window.worldForgeComponentSelectionApi` for inspection and command construction. Inset defaults to individual mode; Region mode is explicit.

The source mesh is not edited in-place by these face operations: the existing geometry pipeline creates a separate result mesh and retains the source as hidden history. Vertex and edge selection are currently selection primitives; they do not yet feed vertex/edge-specific edit operators.

Sculpting and material painting take priority over component selection. Enabling either exits component selection; enabling component selection exits the other two modes. While selecting, camera controls are detached so a click cannot accidentally orbit the model.

Automated unit coverage lives in `worldforge-component-selection.test.mjs`. Mobile visual acceptance and direct interaction QA still require a human check on the published page.
