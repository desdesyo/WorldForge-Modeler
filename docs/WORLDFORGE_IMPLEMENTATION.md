# WorldForge — архитектура и текущий этап реализации

## Цель
Внутренний исполнитель картографа получает простое текстовое описание мира и использует специализированные средства авторинга. Его задача — не раскладывать примитивы, а собирать сцену из полноценных авторских моделей, ландшафта, PBR-материалов, света, растительности, архитектуры и инфраструктуры.

## Реализованный базовый инструментальный слой
- Отдельная Babylon.js Authoring Studio: `engine/v2/worldforge.html`.
- Импорт локальных GLB/glTF-моделей, включая skeletal meshes и animation groups.
- Обязательная фиксация источника, автора и лицензии каждого ассета.
- Heightmap terrain с управляемой плотностью сетки и высотным диапазоном.
- PBR pipeline: albedo, normal, AO, metallic/roughness.
- Seeded placement, slope sampling и mesh instancing для больших наборов повторяющихся объектов.
- LOD-назначение, базовый frustum/culling friendly setup и scene metrics.
- Версионированный JSON recipe для повторного открытия/воспроизведения сцены.
- Отдельные Node regression tests.

## Первый собственный органический объект\n- Добавлен генератор розы `engine/v2/worldforge-rose.mjs`: отдельные высокоплотные индексированные поверхности лепестков, центральные сложенные лепестки, чашелистики, листья, изогнутый сужающийся стебель и шипы. Геометрия создаётся в сцене с нуля; готовая модель не загружается.\n- В Authoring Studio добавлены создание розы с высокой/очень высокой детализацией и экспорт выбранной модели в GLB.\n- Добавлены Node-тесты геометрии лепестка, листа и стебля. Это первый узкий генератор органической модели, а не заявление о завершённом Blender-уровневом пакете или фотореалистичном качестве.\n\n## Следующие инженерные этапы
1. Ассет-менеджер: библиотека, превью, хеши, лицензии, версии и dependency graph.
2. Материалы: texture atlases, splat/blend maps, triplanar projection, decals, terrain biome masks.
3. Environment authoring: spline roads/rivers, erosion-aware terrain, vegetation biomes, architecture kits, scatter masks и density painting.
4. Моделирование: Blender headless worker/Geometry Nodes и собственные mesh-generation workers; импорт результата в WorldForge с проверкой топологии, UV, normals, rig и материалов.
5. Освещение: HDR environment, sky/atmosphere, probes/light baking и time-of-day profiles.
6. QA: UV, duplicate faces, non-manifold, z-fighting, material coverage, collision/nav consistency, screenshot views and automated visual diffs.
7. Экспорт: Babylon GLB для браузерного runtime; отдельный Source export/compiler path с VBSP/VVIS/VRAD/VTF/VMT и QC/SMD.

## Ограничения текущей поставки
Это первый работающий слой инструментов и первый собственный генератор органического объекта (роза), а не готовый автономный AI-генератор любых объектов по тексту. Никакой Blender worker или text-to-3D backend пока не подключён. В браузере доступны локально загружаемые модели; внешний ассет не скачивается автоматически. Экспорт JSON не является GLB, BSP или готовой картой CS:S. Реальное визуальное качество и FPS должны проверяться на собранной сцене.

## Native architectural modeler — cottage v1

- Added `engine/v2/worldforge-cottage.mjs`: provider-independent parametric architectural mesh authoring inside the Babylon.js WorldForge modeler.
- The dedicated cottage task is registered in the offline task runner as `build-cottage`; it is not a Blender worker, imported GLB, or a cube blockout.
- The current authored asset includes two storeys, a separate attached single-car garage, pitched standing-seam roof profiles, garage sectional-door detailing, glazing and frame assemblies, balcony, entrance canopy, rainwater goods, exterior lighting, paving and restrained planting.
- Geometry is returned as editable component meshes with material-role metadata. The offline task checks every component as a closed triangle shell and enforces a 50,000-triangle ceiling.
- The reference modeler exposes a dedicated autonomous cottage cycle: build, instantiate, structural/topology audit, 14-view visual QA, GLB export, round-trip import and cartographer handoff.
- Automated unit coverage verifies the architecture generator and all component topology. Browser acceptance is separately required to capture the actual model and 14-view contact sheet; a passing geometry test alone is not visual acceptance.
- This is a specialized parametric architecture authoring tool, not a general neural text-to-3D model. Architectural proportions and details are editable parameters and require visual review before artistic sign-off.
