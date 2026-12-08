# WorldForge modeler ↔ cartographer handoff

The Reference Modeler and WorldForge authoring cartographer share a browser-side asset bridge.

## Workflow

1. In the cartographer, enter the requested object name and choose **ПОРУЧИТЬ СОЗДАНИЕ МОДЕЛИ МОДЕЛЬЕРУ**.
2. The Reference Modeler opens with that search query. It searches openly licensed Wikimedia Commons photographs and automatically runs its current photo-to-geometry workflow on the first result. Other results remain available for choosing a better view.
3. Review the generated geometry in the modeler and choose **ПЕРЕДАТЬ ГОТОВУЮ МОДЕЛЬ КАРТОГРАФУ**.
4. The modeler exports the authored scene as GLB and writes the binary Blob to IndexedDB. A BroadcastChannel notification wakes an already-open cartographer; a newly opened cartographer checks the latest stored asset.
5. In the cartographer, choose **УКАЗАТЬ ТОЧКУ РАЗМЕЩЕНИЯ** and tap the map. If the point was selected before the model arrived, the object is placed as soon as the GLB is received.
6. The cartographer imports the GLB, centers its bounds over the selected X/Z point, aligns its lowest point to the picked surface height, selects the new object and reports approximate bounding-box intersections.

## Technical details

- Shared module: `worldforge-bridge.mjs`
- Durable handoff: IndexedDB database `solo-worldforge-bridge`, object store `generated-assets`
- Live notification: BroadcastChannel `solo-worldforge-assets`
- No paid service, API key, external upload or manual file download is required for the handoff.
- The selected point is a world-space Babylon.js position. A surface pick supplies its Y coordinate; when no mesh is hit, the cartographer falls back to the Y=0 plane.
- Imported geometry remains editable in the cartographer and can be transformed, duplicated, deleted and included in a scene project.

## Current quality boundary

This completes automatic task dispatch, GLB handoff and point-based placement. It does **not** turn the current reference modeler into a general text-to-production-3D generator. Its automatic creation path is still photo-derived silhouette/relief geometry, and a single photograph cannot verify hidden sides or mechanical details. For vehicles and other complex props, inspect the generated model and use better/multiple references before accepting it. Collision reporting is an approximate AABB warning, not a full physics validation.
