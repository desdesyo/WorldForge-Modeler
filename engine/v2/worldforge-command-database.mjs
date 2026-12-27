import {compileWorldForgeAssembly} from "./worldforge-assembly.mjs?v=1";
// Persistent, typed command language for the WorldForge modeler.
// Commands describe intent and parameters; the modeler owns the meaning and execution.
export const WORLDFORGE_COMMAND_SCHEMA = "solo.worldforge.command/v1";
export const WORLDFORGE_COMMAND_DB_VERSION = "3.4.0";

const clone=value=>structuredClone(value);
const plain=value=>!!value&&typeof value==="object"&&!Array.isArray(value);
const finiteVector=(v,label)=>{if(!plain(v)||!["x","y","z"].every(k=>Number.isFinite(v[k])))throw new TypeError(label+" must contain finite x/y/z values.");return v;};
const ids=values=>Array.isArray(values)&&values.length>0&&values.every(v=>typeof v==="string"&&v.trim());
function axisToken(token){
 const match=/^([+-]?)([XYZ])$/i.exec(String(token||""));
 if(!match)throw new TypeError("Coordinate frame axis must be signed X/Y/Z.");
 return {axis:match[2].toLowerCase(),sign:match[1]==="-"?-1:1};
}
function coordinateFrameAxes(frame={right:"+X",up:"+Y",forward:"+Z"}){
 const axes={right:axisToken(frame.right||"+X"),up:axisToken(frame.up||"+Y"),forward:axisToken(frame.forward||"+Z")};
 if(new Set(Object.values(axes).map(item=>item.axis)).size!==3)throw new TypeError("Coordinate frame must use three unique axes.");
 const vector=item=>({x:item.axis==="x"?item.sign:0,y:item.axis==="y"?item.sign:0,z:item.axis==="z"?item.sign:0});
 const r=vector(axes.right),u=vector(axes.up),f=vector(axes.forward),cross={x:r.y*u.z-r.z*u.y,y:r.z*u.x-r.x*u.z,z:r.x*u.y-r.y*u.x};
 if(cross.x!==f.x||cross.y!==f.y||cross.z!==f.z)throw new TypeError("Coordinate frame must be right-handed: right × up = forward.");
 return axes;
}
export function worldForgeModelVectorToLocal(vector,frame={right:"+X",up:"+Y",forward:"+Z"}){
 finiteVector(vector,"model vector");
 const axes=coordinateFrameAxes(frame),out={x:0,y:0,z:0};
 for(const [key,role] of [["x","right"],["y","up"],["z","forward"]]){
  const mapped=axes[role];out[mapped.axis]+=vector[key]*mapped.sign;
 }
 return out;
}
export function worldForgeModelScaleToLocal(scale,frame={right:"+X",up:"+Y",forward:"+Z"}){
 finiteVector(scale,"model scale");
 const axes=coordinateFrameAxes(frame),out={x:1,y:1,z:1};
 for(const [key,role] of [["x","right"],["y","up"],["z","forward"]])out[axes[role].axis]=scale[key];
 return out;
}
export const WORLDFORGE_PART_CATALOG=Object.freeze({
 "tec9":{
  label:"TEC-9",
  coordinateFrame:{right:"+X",up:"+Y",forward:"+Z",units:"metres"},
  groups:[
   {id:"sights",label:"Прицельные приспособления",parts:["front-sight","rear-sight"]},
   {id:"upper-assembly",label:"Верхняя сборка",parts:["receiver","bolt","barrel","muzzle"]},
   {id:"controls",label:"Органы управления",parts:["trigger","trigger-guard","safety"]},
   {id:"lower-assembly",label:"Нижняя сборка",parts:["frame","grip","magazine-well","magazine"]}
  ],
  parts:[
   ["receiver","Корпус / ствольная коробка",["корпус","ресивер","receiver body"]],
   ["barrel","Ствол",["ствол","barrel"]],
   ["muzzle","Дульная часть",["дуло","дульная часть","muzzle"]],
   ["front-sight","Мушка",["мушка","front sight"]],
   ["rear-sight","Целик",["целик","rear sight"]],
   ["bolt","Затвор",["затвор","bolt","затворная группа"]],
   ["frame","Рамка",["рамка","frame"]],
   ["grip","Рукоять",["рукоять","grip","пистолетная рукоять"]],
   ["magazine-well","Шахта магазина",["шахта магазина","magwell","magazine well"]],
   ["magazine","Магазин",["магазин","mag"]],
   ["trigger","Спусковой крючок",["спуск","спусковой крючок","trigger"]],
   ["trigger-guard","Спусковая скоба",["скоба","спусковая скоба","trigger guard"]],
   ["safety","Предохранитель",["предохранитель","safety"]]
  ].map(([id,label,aliases])=>({id,label,aliases,group:["front-sight","rear-sight"].includes(id)?"sights":["receiver","bolt","barrel","muzzle"].includes(id)?"upper-assembly":["trigger","trigger-guard","safety"].includes(id)?"controls":"lower-assembly"}))
 }
});

export const WORLDFORGE_COMMAND_TEMPLATES=Object.freeze([
 {id:"project.create",command:"PROJECT.CREATE",label:"Создать независимый проект",category:"workflow",template:{op:"PROJECT.CREATE",modelId:"independent-project",name:"Новый авторский проект"},description:"Создаёт пустой корень независимого проекта через командный центр. Не открывает и не изменяет другие модели."},
 {id:"project.save",command:"PROJECT.SAVE",label:"Подготовить сохранение проекта",category:"workflow",template:{op:"PROJECT.SAVE"},description:"Экспортирует GLB, checkpoint и metadata активного проекта через типизированный командный центр; runner сохраняет новую версию в MAIN."},
 {id:"project.open-shared",command:"PROJECT.OPEN_SHARED",label:"Открыть общий проект для редактирования",category:"workflow",template:{op:"PROJECT.OPEN_SHARED",projectId:"shared-project-id",version:"latest"},description:"Загружает любую опубликованную запись shared-project registry в редактируемую рабочую сессию через типизированную команду."},
 {id:"project.import-glb",command:"PROJECT.IMPORT_GLB",label:"Импортировать GLB в активную сессию",category:"workflow",template:{op:"PROJECT.IMPORT_GLB",base64:"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",name:"Imported project",metadata:{}},description:"Импортирует GLB в активную рабочую сессию через валидированный типизированный обработчик; поддерживает рабочие копии и изолированные тестовые модели."},
 {id:"project.checkpoint.restore",command:"PROJECT.CHECKPOINT.RESTORE",label:"Восстановить checkpoint проекта",category:"workflow",template:{op:"PROJECT.CHECKPOINT.RESTORE",checkpoint:{schemaVersion:1,modelId:"project-id"}},description:"Восстанавливает checkpoint только если его projectId совпадает с активным проектом."},
 {id:"scene.inspect",command:"SCENE.INSPECT",label:"Осмотреть структуру сцены",category:"structure",template:{op:"SCENE.INSPECT"},description:"Возвращает иерархию объектов, компонентов, зависимости и состояние Undo/Redo активной модели."},
 {id:"scene.object.create",command:"SCENE.OBJECT.CREATE",label:"Создать пустой объект сцены",category:"structure",template:{op:"SCENE.OBJECT.CREATE",objectId:"assembly-root",name:"Новая сборка",parentId:null},description:"Создаёт устойчивый объектный узел без геометрической заглушки; ID назначается вызывающей стороной."},
 {id:"scene.object.rename",command:"SCENE.OBJECT.RENAME",label:"Переименовать объект сцены",category:"structure",template:{op:"SCENE.OBJECT.RENAME",objectId:"assembly-root",name:"Корпус"},description:"Меняет имя объекта, сохраняя его постоянный ID и связи."},
 {id:"scene.object.reparent",command:"SCENE.OBJECT.REPARENT",label:"Переместить объект в иерархии",category:"structure",template:{op:"SCENE.OBJECT.REPARENT",objectId:"part-01",parentId:"assembly-root"},description:"Меняет родителя объекта с проверкой циклов; локальный transform объекта сохраняется."},
 {id:"scene.object.transform",command:"SCENE.OBJECT.TRANSFORM",label:"Изменить transform объекта",category:"transform",template:{op:"SCENE.OBJECT.TRANSFORM",objectId:"assembly-root",transform:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}},description:"Задаёт локальные позицию, поворот и масштаб объектного узла."},
 {id:"scene.object.delete",command:"SCENE.OBJECT.DELETE",label:"Удалить пустой объект сцены",category:"structure",template:{op:"SCENE.OBJECT.DELETE",objectId:"empty-object"},description:"Удаляет только пустой объект без дочерних объектов, компонентов и зависимостей."},
 {id:"scene.component.attach",command:"SCENE.COMPONENT.ATTACH",label:"Привязать существующий mesh к объекту",category:"structure",template:{op:"SCENE.COMPONENT.ATTACH",componentId:"receiver-component",objectId:"receiver-object",type:"mesh",meshName:"receiver_mesh"},description:"Привязывает существующий mesh по точному имени к стабильному компоненту объектной иерархии; геометрия не создаётся и не копируется."},
 {id:"scene.component.detach",command:"SCENE.COMPONENT.DETACH",label:"Отвязать компонент",category:"structure",template:{op:"SCENE.COMPONENT.DETACH",componentId:"receiver-component"},description:"Отвязывает компонент от объектного узла, сохраняя исходный mesh в корне проекта."},
 {id:"scene.dependency.add",command:"SCENE.DEPENDENCY.ADD",label:"Добавить зависимость",category:"structure",template:{op:"SCENE.DEPENDENCY.ADD",dependencyId:"detail-needs-body",from:"detail",to:"body",kind:"requires"},description:"Добавляет направленную зависимость между существующими объектами/компонентами; циклы запрещены."},
 {id:"scene.dependency.remove",command:"SCENE.DEPENDENCY.REMOVE",label:"Удалить зависимость",category:"structure",template:{op:"SCENE.DEPENDENCY.REMOVE",dependencyId:"detail-needs-body"},description:"Удаляет зависимость по стабильному ID."},
 {id:"scene.transaction.begin",command:"SCENE.TRANSACTION.BEGIN",label:"Начать атомарную группу операций",category:"workflow",template:{op:"SCENE.TRANSACTION.BEGIN",transactionId:"scene-edit-001",label:"Собрать верхнюю группу"},description:"Открывает одну транзакцию сцены; все последующие SCENE-команды войдут в один шаг Undo."},
 {id:"scene.transaction.commit",command:"SCENE.TRANSACTION.COMMIT",label:"Зафиксировать транзакцию сцены",category:"workflow",template:{op:"SCENE.TRANSACTION.COMMIT",transactionId:"scene-edit-001"},description:"Проверяет целостность сцены и фиксирует всю группу изменений одним шагом истории."},
 {id:"scene.transaction.rollback",command:"SCENE.TRANSACTION.ROLLBACK",label:"Откатить транзакцию сцены",category:"workflow",template:{op:"SCENE.TRANSACTION.ROLLBACK",transactionId:"scene-edit-001"},description:"Отменяет все незакоммиченные структурные изменения текущей транзакции."},
 {id:"scene.undo",command:"SCENE.UNDO",label:"Отменить операцию сцены",category:"workflow",template:{op:"SCENE.UNDO"},description:"Возвращает предыдущее подтверждённое состояние объектной структуры."},
 {id:"scene.redo",command:"SCENE.REDO",label:"Повторить операцию сцены",category:"workflow",template:{op:"SCENE.REDO"},description:"Повторяет отменённое состояние, пока история не была изменена новой операцией."},
 {id:"authoring.references.list",command:"AUTHORING.REFERENCES.LIST",label:"Список сохранённых референсов",category:"references",template:{op:"AUTHORING.REFERENCES.LIST"},description:"Возвращает ID, имя, тип, размер и доступные сведения об источнике сохранённых изображений, чтобы выбрать точные referenceIds для плана."},
 {id:"authoring.references.import-url",command:"AUTHORING.REFERENCES.IMPORT_URL",label:"Импортировать референс из разрешённого GitHub-источника",category:"references",template:{op:"AUTHORING.REFERENCES.IMPORT_URL",url:"https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/playside.png",name:"playside.png",referenceId:"navaja-playside",referenceUse:"Navaja v3 geometry reference"},description:"Загружает разрешённое исходное фото в локальную библиотеку, фиксируя URL, имя и назначение; источник проверяется allowlist."},
 {id:"authoring.plan.create",command:"AUTHORING.PLAN.CREATE",label:"Создать план моделирования по референсам",category:"workflow",template:{op:"AUTHORING.PLAN.CREATE",planId:"knife-01",objectName:"Охотничий нож",objectType:"hand-authored-prop",referenceIds:["reference-id-1","reference-id-2"],units:"metres",coordinateFrame:{right:"+X",up:"+Y",forward:"+Z"}},description:"Создаёт план на основе двух и более уже сохранённых изображений. В provenance фиксируются SHA-256, источник, лицензия (unknown если не указана), размеры и назначение; фото не подменяются текстовыми описаниями."},
 {id:"authoring.plan.inspect",command:"AUTHORING.PLAN.INSPECT",label:"Проверить план и текущий этап",category:"workflow",template:{op:"AUTHORING.PLAN.INSPECT"},description:"Показывает текущую стадию, сохранённые источники, отпечатки геометрии, аудиты и неизменяемые квитанции этапов."},
 {id:"authoring.stage.complete",command:"AUTHORING.STAGE.COMPLETE",label:"Зафиксировать завершение этапа",category:"workflow",template:{op:"AUTHORING.STAGE.COMPLETE",stage:"blockout",note:"Пропорции проверены по сохранённым референсам."},description:"Закрывает только текущий этап по порядку. Геометрические этапы требуют нового реального fingerprint; технический этап запускает live audit; этапы референсов и визуальной приёмки требуют явного подтверждения в диалоге."},
 {id:"model.inspect",command:"MODEL.INSPECT",label:"Осмотреть модель",category:"inspection",template:{op:"MODEL.INSPECT"},description:"Сводка сцены, мешей, размеров, компонентов и материалов."},
 {id:"model.root.scale",command:"MODEL.ROOT.SCALE",label:"Масштабировать модель целиком",category:"transform",template:{op:"MODEL.ROOT.SCALE",scale:{x:1,y:1,z:1},mode:"absolute"},description:"Равномерно или по осям масштабировать корневой узел целиком, сохраняя взаимное расположение и локальную геометрию всех деталей."},
 {id:"autopilot.inspect",command:"AUTOPILOT.INSPECT",label:"Проверить автопилот",category:"workflow",template:{op:"AUTOPILOT.INSPECT"},description:"Прочитать текущий этап MFG, подтверждённые проверки, оставшиеся этапы и разрешённое действие без изменения модели."},
 {id:"autopilot.run-current-stage",command:"AUTOPILOT.RUN_CURRENT_STAGE",label:"Выполнить текущий этап",category:"workflow",template:{op:"AUTOPILOT.RUN_CURRENT_STAGE"},description:"Выполнить только действие текущего разрешённого этапа и подтвердить его свидетельство; остановиться при ошибке или отсутствии подтверждения."},
 {id:"mfg.reference.import",command:"MFG.REFERENCE.IMPORT",label:"Добавить фото в MFG Workbench",category:"references",template:{op:"MFG.REFERENCE.IMPORT",viewId:"tec9-original-left"},description:"Импортировать один из двух проверенных фоторакурсов TEC-9 в локальную библиотеку MFG Workbench; принимает только фиксированные источники."},
 {id:"mfg.reference.confirm",command:"MFG.REFERENCE.CONFIRM",label:"Подтвердить набор референсов",category:"references",template:{op:"MFG.REFERENCE.CONFIRM"},description:"Подтвердить наличие двух обязательных профильных фотографий TEC-9."},
 {id:"reference.analyze",command:"REFERENCE.ANALYZE",label:"Проанализировать референсы TEC-9",category:"references",template:{op:"REFERENCE.ANALYZE",observations:{"tec9-original-left":["передний контур ствольной коробки","линия верхней планки и прицела","стык рукояти с магазином"],"tec9-original-right":["контур задней крышки корпуса","граница боковой панели","профиль спусковой скобы"]}},description:"Записать структурированные визуальные ориентиры, выделенные при изучении фотографий: минимум три для каждого ракурса. Движок проверяет полноту записей, но не подменяет собой компьютерное зрение."},
 {id:"reference.align",command:"REFERENCE.ALIGN",label:"Совместить референсы и масштаб",category:"references",template:{op:"REFERENCE.ALIGN",lengthMm:330,axisMap:{length:"x",height:"y",width:"z"}},description:"Привязать длину, высоту и ширину фотографий к осям модели по измеренному размеру. Без привязки геометрические команды заблокированы."},
 {id:"reference.silhouette.check",command:"REFERENCE.SILHOUETTE.CHECK",label:"Автоматически сравнить силуэты с фото",category:"references",template:{op:"REFERENCE.SILHOUETTE.CHECK",scope:"blockout"},description:"Снять модель в ортографических левых и правых профильных ракурсах, сравнить нормализованные силуэты с обоими фото, рассчитать IoU и карту расхождений. Для прохождения оба ракурса должны набрать не менее 72%; результат привязан к fingerprint геометрии."},
 {id:"reference.verify",command:"REFERENCE.VERIFY",label:"Подтвердить сверку по фото",category:"references",template:{op:"REFERENCE.VERIFY",scope:"blockout",approvedViewIds:["tec9-original-left","tec9-original-right"],notes:{"tec9-original-left":"Профиль проверен по контуру корпуса, планке и стыку рукояти.","tec9-original-right":"Профиль проверен по задней крышке, боковой панели и скобе."}},description:"Зафиксировать ручную проверку обоих ракурсов после успешного автоматического REFERENCE.SILHOUETTE.CHECK. Сверка также привязана к fingerprint."},
 {id:"mfg.blockout.save",command:"MFG.BLOCKOUT.SAVE",label:"Сохранить текущий Blockout",category:"workflow",template:{op:"MFG.BLOCKOUT.SAVE"},description:"Сохранить текущую исходную геометрию R4 как отдельный Blockout snapshot, не меняя меши."},
 {id:"mfg.high-poly.save",command:"MFG.HIGH_POLY.SAVE",label:"Сохранить High Poly Master",category:"workflow",template:{op:"MFG.HIGH_POLY.SAVE"},description:"Сохранить отдельный High Poly Master только после реальных изменений геометрии относительно Blockout."},
 {id:"mfg.high-poly.reopen",command:"MFG.HIGH_POLY.REOPEN",label:"Повторно открыть High Poly",category:"workflow",template:{op:"MFG.HIGH_POLY.REOPEN"},description:"Вернуть этап High Poly для корректировки после сохранённого snapshot; сбросить только High Poly evidence, не меняя геометрию."},
 {id:"mfg.uv.inspect",command:"MFG.UV.INSPECT",label:"Диагностика UV",category:"quality",template:{op:"MFG.UV.INSPECT"},description:"Проверить UV0 текущего Low Poly и вернуть полный отчёт, включая меши и причины отказа."},
 {id:"mfg.uv.unwrap",command:"MFG.UV.UNWRAP",label:"Развернуть UV0",category:"quality",template:{op:"MFG.UV.UNWRAP"},description:"Создать UV0 Atlas на High Poly через проверенный шестичартовый unwrap, сохранив геометрию, материалы и семантические привязки."},
 {id:"mfg.uv.unwrap-low-poly",command:"MFG.UV.UNWRAP_LOW_POLY",label:"Развернуть UV0 Low Poly",category:"quality",template:{op:"MFG.UV.UNWRAP_LOW_POLY"},description:"Создать UV0 Atlas на отдельном Low Poly после упрощения, не меняя число треугольников."},
 {id:"part.catalog",command:"PART.CATALOG",label:"Каталог деталей",category:"structure",template:{op:"PART.CATALOG",modelId:"tec9"},description:"Показать типовой семантический состав объекта и рекомендуемые группы; не назначает mesh автоматически."},
 {id:"part.list",command:"PART.LIST",label:"Список именных деталей",category:"structure",template:{op:"PART.LIST"},description:"Показать семантические детали и неразмеченные меши."},
 {id:"part.bind",command:"PART.BIND",label:"Назначить имя детали",category:"structure",template:{op:"PART.BIND",partId:"barrel",meshName:"точное имя mesh",label:"Ствол",aliases:["ствол","barrel"],group:"upper-assembly"},description:"Связать существующий mesh с постоянным именем, русскими/английскими синонимами и группой."},
 {id:"part.select",command:"PART.SELECT",label:"Выбрать деталь",category:"selection",template:{op:"PART.SELECT",target:"barrel"},description:"Выбрать одну деталь по ID, имени или синониму."},
 {id:"group.bind",command:"GROUP.BIND",label:"Создать группу деталей",category:"structure",template:{op:"GROUP.BIND",groupId:"upper-assembly",label:"Верхняя сборка",parts:["receiver","bolt","barrel"]},description:"Создать именованную группу из уже размеченных деталей."},
 {id:"group.select",command:"GROUP.SELECT",label:"Выбрать группу",category:"selection",template:{op:"GROUP.SELECT",target:"upper-assembly"},description:"Выбрать набор деталей для общей операции."},
 {id:"transform.apply",command:"TRANSFORM.APPLY",label:"Точное положение и размер",category:"transform",template:{op:"TRANSFORM.APPLY",target:"barrel",space:"model",position:{x:0,y:0,z:0},rotationDeg:{x:0,y:0,z:0},scale:{x:1,y:1,z:1},mode:"absolute"},description:"Переместить, повернуть и масштабировать деталь в локальной или мировой системе координат."},
 {id:"geometry.separate",command:"GEOMETRY.SEPARATE",label:"Разделить свободные компоненты",category:"geometry",template:{op:"GEOMETRY.SEPARATE",target:"mesh_A",maxComponents:256,maxTriangles:250000},description:"Разбивает один mesh на отдельные mesh по связным компонентам вершин; исходник сохраняется скрытым."},
 {id:"geometry.split",command:"GEOMETRY.SPLIT",label:"Отделить выбранные полигоны",category:"geometry",template:{op:"GEOMETRY.SPLIT",target:"mesh_A",faceIndices:[0],maxTriangles:250000},description:"Отделяет явно перечисленные треугольные грани в новый mesh, а остаток сохраняет отдельным mesh; исходник остаётся скрытым."},
 {id:"geometry.join",command:"GEOMETRY.JOIN",label:"Объединить mesh",category:"geometry",template:{op:"GEOMETRY.JOIN",targets:["mesh_A","mesh_B"],maxTriangles:250000},description:"Объединяет два и более явно перечисленных mesh с одинаковыми родителем и transform; UV/нормали/цвета и назначения материалов переносятся в результирующую геометрию."},
 {id:"geometry.weld",command:"GEOMETRY.WELD",label:"Сварить вершины",category:"geometry",template:{op:"GEOMETRY.WELD",target:"mesh_A",tolerance:0.0001,preserveUVSeams:true,preserveMaterialSeams:true},description:"Объединяет совпадающие вершины в заданном допуске; UV- и material-швы защищаются отдельными ограничениями."},
 {id:"geometry.fill-holes",command:"GEOMETRY.FILL_HOLES",label:"Закрыть отверстие",category:"geometry",template:{op:"GEOMETRY.FILL_HOLES",target:"mesh_A",boundaryLoop:[0,1,2],planarityTolerance:0.001},description:"Явно закрывает выбранный граничный контур; поддерживается простой планарный контур с проверкой отклонения от плоскости."},
 {id:"geometry.loop-cut",command:"GEOMETRY.LOOP_CUT",label:"Loop Cut / Edge Slide",category:"geometry",template:{op:"GEOMETRY.LOOP_CUT",target:"mesh_A",seedEdge:[0,1],slide:0,maxTriangles:250000,maxLoopEdges:4096},description:"Автоматически прослеживает замкнутый edge loop от выбранного seedEdge или принимает явный loopEdges; slide смещает точки вдоль рёбер. UV0 не переносится."},
 {id:"geometry.bevel",command:"GEOMETRY.BEVEL",label:"Скруглить рёбра геометрией",category:"geometry",template:{op:"GEOMETRY.BEVEL",target:"receiver",width:0.02,segments:3,profile:0.5,clampOverlap:true,angleThresholdDeg:1},description:"Не разрушительный Bevel в стеке. Ширина в единицах модели; ограничения топологии проверяются исполнителем."},
 {id:"geometry.component-transform",command:"GEOMETRY.COMPONENT_TRANSFORM",label:"Трансформировать выбранные вершины",category:"geometry",template:{op:"GEOMETRY.COMPONENT_TRANSFORM",target:"mesh_A",vertexIndices:[0],mode:"translate",vector:{x:0,y:0,z:0},maxTriangles:250000},description:"Move / Scale / Rotate только явно выбранных вершин. Создаёт отдельный результат, сохраняет исходный mesh и топологию; UV0 не переносится."},
 {id:"geometry.deform",command:"GEOMETRY.DEFORM",label:"Точная локальная деформация",category:"geometry",template:{op:"GEOMETRY.DEFORM",target:"receiver",space:"model",deformMode:"translate",region:{shape:"box",min:{x:-0.2,y:0,z:-0.1},max:{x:0.2,y:0.4,z:0.1}},vector:{x:0,y:0.02,z:0},falloff:0.03},description:"Деформация только вершин внутри заданного box/sphere региона, с точным вектором и плавным falloff."},
 {id:"geometry.subdivide",command:"GEOMETRY.SUBDIVIDE",label:"Увеличить плотность сетки",category:"geometry",template:{op:"GEOMETRY.SUBDIVIDE",target:"grip",levels:1},description:"Loop subdivision, 1–3 уровня; не заменяет контролируемую деформацию формы."},
 {id:"geometry.mirror",command:"GEOMETRY.MIRROR",label:"Отразить деталь (live)",category:"geometry",template:{op:"GEOMETRY.MIRROR",target:"receiver",axis:"x",offset:0},description:"Неразрушающее live-отражение через стек модификаторов."},
 {id:"geometry.mirror-apply",command:"GEOMETRY.MIRROR_APPLY",label:"Симметрично собрать обе стороны",category:"geometry",template:{op:"GEOMETRY.MIRROR_APPLY",target:"knife-half",axis:"x",offset:0,tolerance:0.00001,maxTriangles:80000},description:"Создаёт единую индексированную геометрию из исходной половины и зеркальной стороны; вершины на плоскости симметрии общие, winding отражённых треугольников развёрнут, UV0/vertex colors сохраняются."},
 {id:"geometry.array",command:"GEOMETRY.ARRAY",label:"Массив повторов",category:"geometry",template:{op:"GEOMETRY.ARRAY",target:"sights",axis:"x",count:2,spacing:0.1},description:"Повторить выбранные детали с точным шагом."},
 {id:"geometry.stack.inspect",command:"GEOMETRY.STACK.INSPECT",label:"Осмотреть стек",category:"geometry",template:{op:"GEOMETRY.STACK.INSPECT"},description:"Состояние живого стека, порядок модификаторов, источник и число треугольников."},
 {id:"geometry.stack.apply",command:"GEOMETRY.STACK.APPLY",label:"Применить стек",category:"geometry",template:{op:"GEOMETRY.STACK.APPLY"},description:"Подтвердить все изменения стека и записать их в исходный mesh."},
 {id:"geometry.stack.discard",command:"GEOMETRY.STACK.DISCARD",label:"Отменить стек",category:"geometry",template:{op:"GEOMETRY.STACK.DISCARD"},description:"Отбросить все временные операции и восстановить исходный mesh."},
 {id:"geometry.stack.refresh",command:"GEOMETRY.STACK.REFRESH",label:"Обновить источник",category:"geometry",template:{op:"GEOMETRY.STACK.REFRESH"},description:"Пересчитать стек от обновлённой исходной геометрии."},
 {id:"material.assign",command:"MATERIAL.ASSIGN",label:"Назначить PBR-материал",category:"materials",template:{op:"MATERIAL.ASSIGN",target:"receiver",name:"matte-polymer",baseColor:"#25282b",roughness:0.72,metallic:0.12},description:"Назначить физически описанный материал с явными Base Color, Roughness и Metallic."},
 {id:"inspect.component",command:"INSPECT.COMPONENT",label:"Измерить деталь",category:"inspection",template:{op:"INSPECT.COMPONENT",target:"barrel"},description:"Получить размеры, мировой bounding box, transform, mesh/triangle count."},
 {id:"inspect.group",command:"INSPECT.GROUP",label:"Проверить сборку",category:"inspection",template:{op:"INSPECT.GROUP",target:"upper-assembly"},description:"Проверить все детали группы и их пространственные отношения."},
 {id:"view.set-camera",command:"VIEW.SET_CAMERA",label:"Установить ракурс камеры",category:"inspection",template:{op:"VIEW.SET_CAMERA",alpha:1.57,beta:0.2,radius:3.6,target:{x:0,y:0,z:0}},description:"Типизированно задаёт безопасный ракурс ArcRotateCamera для воспроизводимых фронтальных, обратных и перспективных кадров."},
 {id:"view.frame",command:"VIEW.FRAME",label:"Навести камеру на деталь",category:"inspection",template:{op:"VIEW.FRAME",target:"receiver"},description:"Навести активную камеру на bounding box выбранной детали или группы."},
 {id:"audit.geometry",command:"AUDIT.GEOMETRY",label:"Проверить геометрию",category:"quality",template:{op:"AUDIT.GEOMETRY",target:"all"},description:"Проверить конечность координат, индексы, размеры и бюджет геометрии."},
 {id:"assembly.create",command:"ASSEMBLY.CREATE",label:"Собрать предмет из деталей",category:"geometry",template:{op:"ASSEMBLY.CREATE",name:"Object",parts:[{name:"body",shape:"box",size:[0.4,0.1,0.4],color:"#8a5a34"}]},description:"Создаёт предмет из списка деталей (box, cylinder, lathe, tube). Каждая деталь — отдельный замкнутый редактируемый меш; висящие детали отклоняются."},
 {id:"batch.run",command:"BATCH.RUN",label:"Групповая последовательность",category:"batch",template:{op:"BATCH.RUN",commands:[{op:"PART.SELECT",target:"receiver"},{op:"INSPECT.COMPONENT",target:"receiver"}]},description:"Выполнить заранее валидированный список команд по порядку; остановиться на первой ошибке."},
 {id:"material.texture",command:"MATERIAL.TEXTURE",label:"Нанести текстуру по UV",category:"materials",template:{op:"MATERIAL.TEXTURE",uv:{x:0.5,y:0.5},channel:"albedo",color:"#ffffff",radius:12,opacity:0.85,softness:0.7},description:"Нанести мазок на активный материал по UV-координатам: albedo, AO, roughness, metallic или маска слоя."},
 {id:"inspect.render",command:"INSPECT.RENDER",label:"Снять контрольный кадр",category:"inspection",template:{op:"INSPECT.RENDER"},description:"Получить PNG контрольного кадра текущего viewport с размерами и данными активной камеры."},
 {id:"geometry.delete",command:"GEOMETRY.DELETE",label:"Удалить выбранные меши активного проекта",category:"geometry",template:{op:"GEOMETRY.DELETE",target:"all"},description:"Удаляет только меши активного model root через типизированную команду; применяется при полной замене геометрии с сохранением предыдущей версии проекта."},
 {id:"geometry.create-mesh",command:"GEOMETRY.CREATE_MESH",label:"Создать авторский компонент из проверенной геометрии",category:"geometry",template:{op:"GEOMETRY.CREATE_MESH",name:"Authored component",positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],material:{color:"#777777",roughness:0.65,metallic:0.2}},description:"Создаёт отдельный компонент только по явной проверенной геометрии, переданной в типизированной команде; лимиты вершин/треугольников и атрибутов проверяются до изменения сцены."},
 {id:"geometry.boolean",command:"GEOMETRY.BOOLEAN",label:"Булева операция над мешами",category:"geometry",template:{op:"GEOMETRY.BOOLEAN",target:"mesh_A",tool:"mesh_B",operation:"subtract"},description:"BSP CSG: union, subtract или intersect. Создаёт отдельный результат, исходники сохраняет."},
 {id:"geometry.remesh",command:"GEOMETRY.REMESH",label:"Равномерная перестройка сетки",category:"geometry",template:{op:"GEOMETRY.REMESH",target:"mesh_A",targetEdgeLength:0.08,iterations:3,smoothing:0.12},description:"Перестраивает триангуляцию через согласованное разбиение общих рёбер и опциональное сглаживание, сохраняя исходный меш."},
 {id:"geometry.voxel-remesh",command:"GEOMETRY.VOXEL_REMESH",label:"Voxel Remesh",category:"geometry",template:{op:"GEOMETRY.VOXEL_REMESH",target:"mesh_A",voxelSize:0.05,maxVoxels:250000,maxTriangles:250000},description:"Бинарная вокселизация замкнутого меша и извлечение границы занятых вокселей; блочный результат без UV0, исходник сохраняется."},
 {id:"geometry.sdf-remesh",command:"GEOMETRY.SDF_REMESH",label:"SDF Remesh",category:"geometry",template:{op:"GEOMETRY.SDF_REMESH",target:"mesh_A",cellSize:0.05,bandWidth:4,maxSamples:250000,maxTriangles:250000},description:"Подписанное поле расстояний с извлечением нулевой изоповерхности marching tetrahedra; отдельный алгоритм от бинарного Voxel Remesh, UV0 не сохраняется."},
 {id:"geometry.decimate",command:"GEOMETRY.DECIMATE",label:"Quadric Decimate",category:"geometry",template:{op:"GEOMETRY.DECIMATE",target:"mesh_A",targetRatio:0.5,preserveBoundaries:true,preserveUVSeams:true,preserveMaterialSeams:true,preserveSharpEdges:false,sharpAngleDeg:45,maxTriangles:250000},description:"QEM edge-collapse с целевым отношением треугольников, UV и material seam/boundary/feature constraints; возвращает измеренную ошибку."},
 {id:"geometry.quad-remesh",command:"GEOMETRY.QUAD_REMESH",label:"Quad Remesh / Retopology",category:"geometry",template:{op:"GEOMETRY.QUAD_REMESH",target:"mesh_A",cellSize:0.05,bandWidth:4,maxSamples:250000,maxQuads:250000,preserveSharpFeatures:true,featureAngleDeg:45},description:"Dual Contouring + QEF: создаёт quad-dominant топологию, затем триангулирует её только для Babylon runtime; UV0 не сохраняется."}
]);

export const WORLDFORGE_COMMAND_CAPABILITIES=Object.freeze({
 "PROJECT.CREATE":{status:"implemented",mutates:true,stage:"project-init"},
 "PROJECT.SAVE":{status:"implemented",mutates:false},
 "PROJECT.OPEN_SHARED":{status:"implemented",mutates:true},
 "PROJECT.IMPORT_GLB":{status:"implemented",mutates:true},
 "PROJECT.CHECKPOINT.RESTORE":{status:"implemented",mutates:true,stage:"current-only"},
 "AUTHORING.REFERENCES.LIST":{status:"implemented",mutates:false},
 "AUTHORING.REFERENCES.IMPORT_URL":{status:"implemented",mutates:true},
 "AUTHORING.PLAN.CREATE":{status:"implemented",mutates:true},
 "AUTHORING.PLAN.INSPECT":{status:"implemented",mutates:false},
 "AUTHORING.STAGE.COMPLETE":{status:"implemented",mutates:true,stage:"current-only"},
 "MODEL.INSPECT":{status:"implemented",mutates:false},
 "SCENE.INSPECT":{status:"implemented",mutates:false},
 "SCENE.OBJECT.CREATE":{status:"implemented",mutates:true},
 "SCENE.OBJECT.RENAME":{status:"implemented",mutates:true},
 "SCENE.OBJECT.REPARENT":{status:"implemented",mutates:true},
 "SCENE.OBJECT.TRANSFORM":{status:"implemented",mutates:true},
 "SCENE.OBJECT.DELETE":{status:"implemented",mutates:true},
 "SCENE.COMPONENT.ATTACH":{status:"implemented",mutates:true},
 "SCENE.COMPONENT.DETACH":{status:"implemented",mutates:true},
 "SCENE.DEPENDENCY.ADD":{status:"implemented",mutates:true},
 "SCENE.DEPENDENCY.REMOVE":{status:"implemented",mutates:true},
 "SCENE.TRANSACTION.BEGIN":{status:"implemented",mutates:true},
 "SCENE.TRANSACTION.COMMIT":{status:"implemented",mutates:true},
 "SCENE.TRANSACTION.ROLLBACK":{status:"implemented",mutates:true},
 "SCENE.UNDO":{status:"implemented",mutates:true},
 "SCENE.REDO":{status:"implemented",mutates:true},
 "MODEL.ROOT.SCALE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "AUTOPILOT.INSPECT":{status:"implemented",mutates:false},
 "AUTOPILOT.RUN_CURRENT_STAGE":{status:"implemented",mutates:true,stage:"current-only"},
 "MFG.REFERENCE.IMPORT":{status:"implemented",mutates:true,stage:"references"},
 "MFG.REFERENCE.CONFIRM":{status:"implemented",mutates:true,stage:"references"},
 "REFERENCE.ANALYZE":{status:"implemented",mutates:true,stage:"references"},
 "REFERENCE.ALIGN":{status:"implemented",mutates:true,stage:"references"},
 "REFERENCE.SILHOUETTE.CHECK":{status:"implemented",mutates:true,stage:["blockout","high-poly","visual-review"]},
 "REFERENCE.VERIFY":{status:"implemented",mutates:true,stage:["blockout","high-poly","visual-review"]},
 "MFG.BLOCKOUT.SAVE":{status:"implemented",mutates:true,stage:"blockout"},
 "MFG.HIGH_POLY.SAVE":{status:"implemented",mutates:true,stage:"high-poly"},
 "MFG.HIGH_POLY.REOPEN":{status:"implemented",mutates:true,stage:"low-poly-reopen"},
 "MFG.UV.INSPECT":{status:"implemented",mutates:false,stage:"uv"},
 "MFG.UV.UNWRAP":{status:"implemented",mutates:true,stage:"high-poly"},
 "MFG.UV.UNWRAP_LOW_POLY":{status:"implemented",mutates:true,stage:"uv"},
 "PART.LIST":{status:"implemented",mutates:false},
 "PART.CATALOG":{status:"implemented",mutates:false},
 "PART.BIND":{status:"implemented",mutates:true},
 "PART.SELECT":{status:"implemented",mutates:false},
 "GROUP.BIND":{status:"implemented",mutates:true},
 "GROUP.SELECT":{status:"implemented",mutates:false},
 "TRANSFORM.APPLY":{status:"implemented",mutates:true},
 "GEOMETRY.SEPARATE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.SPLIT":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.JOIN":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.WELD":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.FILL_HOLES":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.LOOP_CUT":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.BEVEL":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.EXTRUDE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.INSET":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.COMPONENT_TRANSFORM":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.BRIDGE_LOOPS":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.SUBDIVIDE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.MIRROR":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.MIRROR_APPLY":{status:"implemented",mutates:true,stage:["blockout","primary-forms","details"]},
 "GEOMETRY.ARRAY":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.STACK.INSPECT":{status:"implemented",mutates:false},
 "GEOMETRY.STACK.APPLY":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.STACK.DISCARD":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.STACK.REFRESH":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "MATERIAL.ASSIGN":{status:"implemented",mutates:true},
 "INSPECT.COMPONENT":{status:"implemented",mutates:false},
 "INSPECT.GROUP":{status:"implemented",mutates:false},
 "VIEW.FRAME":{status:"implemented",mutates:false},
 "VIEW.SET_CAMERA":{status:"implemented",mutates:true},
 "AUDIT.GEOMETRY":{status:"implemented",mutates:false},
 "BATCH.RUN":{status:"implemented",mutates:true},
 "ASSEMBLY.CREATE":{status:"implemented",mutates:true,stage:["blockout","primary-forms","details"]},
 "GEOMETRY.DEFORM":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.DELETE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.CREATE_MESH":{status:"implemented",mutates:true,stage:["blockout","primary-forms","details"]},
 "GEOMETRY.BOOLEAN":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.REMESH":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.VOXEL_REMESH":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.SDF_REMESH":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.DECIMATE":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "GEOMETRY.QUAD_REMESH":{status:"implemented",mutates:true,stage:["blockout","high-poly"]},
 "MATERIAL.TEXTURE":{status:"implemented",mutates:true},
 "INSPECT.RENDER":{status:"implemented",mutates:false}
});

export function getWorldForgeCommandTemplate(idOrCommand){
 const key=String(idOrCommand||"").toUpperCase();
 const found=WORLDFORGE_COMMAND_TEMPLATES.find(item=>item.id===idOrCommand||item.command===key);
 return found?clone(found):null;
}
export function validateWorldForgeCommand(command,{allowBatch=true}={}){
 if(!plain(command)||typeof command.op!=="string")throw new TypeError("Команда должна быть объектом с полем op.");
 const op=command.op.toUpperCase(),cap=WORLDFORGE_COMMAND_CAPABILITIES[op];
 if(!cap)throw new RangeError("Неизвестная команда "+op+". Получи список из commandCenter.help().");
 const fields={
  "PROJECT.CREATE":["modelId","name"],
  "PROJECT.SAVE":[],
  "PROJECT.OPEN_SHARED":["projectId","version"],
  "PROJECT.IMPORT_GLB":["base64","name","metadata"],
  "PROJECT.CHECKPOINT.RESTORE":["checkpoint"],
  "AUTHORING.REFERENCES.LIST":[],
  "AUTHORING.REFERENCES.IMPORT_URL":["url","name","referenceId","referenceUse"],
  "AUTHORING.PLAN.CREATE":["planId","objectName","objectType","referenceIds","units","coordinateFrame"],
  "AUTHORING.PLAN.INSPECT":[],
  "AUTHORING.STAGE.COMPLETE":["stage","note"],
  "MODEL.INSPECT":[],
  "SCENE.INSPECT":[],
  "SCENE.OBJECT.CREATE":["objectId","name","parentId","transform"],
  "SCENE.OBJECT.RENAME":["objectId","name"],
  "SCENE.OBJECT.REPARENT":["objectId","parentId"],
  "SCENE.OBJECT.TRANSFORM":["objectId","transform"],
  "SCENE.OBJECT.DELETE":["objectId"],
  "SCENE.COMPONENT.ATTACH":["componentId","objectId","type","meshName","metadata"],
  "SCENE.COMPONENT.DETACH":["componentId"],
  "SCENE.DEPENDENCY.ADD":["dependencyId","from","to","kind"],
  "SCENE.DEPENDENCY.REMOVE":["dependencyId"],
  "SCENE.TRANSACTION.BEGIN":["transactionId","label"],
  "SCENE.TRANSACTION.COMMIT":["transactionId"],
  "SCENE.TRANSACTION.ROLLBACK":["transactionId"],
  "SCENE.UNDO":[],
  "SCENE.REDO":[],
  "MODEL.ROOT.SCALE":["scale","mode"],
  "AUTOPILOT.INSPECT":[],
  "AUTOPILOT.RUN_CURRENT_STAGE":[],
  "MFG.REFERENCE.IMPORT":["viewId"],
  "MFG.REFERENCE.CONFIRM":[],
  "REFERENCE.ANALYZE":["observations"],
  "REFERENCE.ALIGN":["lengthMm","axisMap"],
  "REFERENCE.SILHOUETTE.CHECK":["scope"],
  "REFERENCE.VERIFY":["scope","approvedViewIds","notes"],
  "MFG.BLOCKOUT.SAVE":[],
  "MFG.HIGH_POLY.SAVE":[],
  "MFG.HIGH_POLY.REOPEN":[],
  "MFG.UV.INSPECT":[],
  "MFG.UV.UNWRAP":[],
  "MFG.UV.UNWRAP_LOW_POLY":[],
  "PART.CATALOG":["modelId"],
  "PART.LIST":[],
  "PART.BIND":["partId","meshName","label","aliases","group"],
  "PART.SELECT":["target"],
  "GROUP.BIND":["groupId","label","parts","aliases"],
  "GROUP.SELECT":["target"],
  "TRANSFORM.APPLY":["target","space","position","rotationDeg","scale","mode"],
  "GEOMETRY.SEPARATE":["target","maxComponents","maxTriangles"],
  "GEOMETRY.SPLIT":["target","faceIndices","maxTriangles"],
  "GEOMETRY.JOIN":["target","targets","maxTriangles"],
  "GEOMETRY.WELD":["target","tolerance","preserveUVSeams","preserveMaterialSeams","maxTriangles"],
  "GEOMETRY.FILL_HOLES":["target","boundaryLoop","planarityTolerance","maxTriangles"],
  "GEOMETRY.LOOP_CUT":["target","loopEdges","seedEdge","slide","maxTriangles","maxLoopEdges","maxSearchStates"],
  "GEOMETRY.BEVEL":["target","width","segments","profile","selectedEdges","clampOverlap","angleThresholdDeg","bevelMaterialIndex"],
  "GEOMETRY.EXTRUDE":["target","faceIndices","distance","maxTriangles"],
  "GEOMETRY.INSET":["target","faceIndices","width","clampOverlap","maxTriangles","mode","planarityTolerance"],
  "GEOMETRY.COMPONENT_TRANSFORM":["target","vertexIndices","mode","vector","pivot","maxTriangles"],
  "GEOMETRY.BRIDGE_LOOPS":["target","loopA","loopB","segments","twist","maxTriangles","maxVertices"],
  "GEOMETRY.SUBDIVIDE":["target","levels"],
  "GEOMETRY.MIRROR":["target","axis","offset"],
  "GEOMETRY.MIRROR_APPLY":["target","axis","offset","tolerance","maxTriangles","name"],
  "GEOMETRY.ARRAY":["target","axis","count","spacing"],
  "GEOMETRY.STACK.INSPECT":[],
  "GEOMETRY.STACK.APPLY":[],
  "GEOMETRY.STACK.DISCARD":[],
  "GEOMETRY.STACK.REFRESH":[],
  "GEOMETRY.DEFORM":["target","space","deformMode","region","vector","pivot","falloff"],
  "GEOMETRY.DELETE":["target"],
  "GEOMETRY.CREATE_MESH":["name","positions","indices","uvs","colors","material","position","rotationDeg","groupId","maxVertices","maxTriangles"],
  "GEOMETRY.BOOLEAN":["target","tool","operation","maxTriangles"],
  "GEOMETRY.REMESH":["target","targetEdgeLength","iterations","smoothing","maxTriangles"],
  "GEOMETRY.VOXEL_REMESH":["target","voxelSize","maxVoxels","maxTriangles","maxRayTests"],
  "GEOMETRY.SDF_REMESH":["target","cellSize","bandWidth","maxSamples","maxTriangles","maxDistanceTests","maxRayTests"],
  "GEOMETRY.DECIMATE":["target","targetRatio","targetTriangles","maxTriangles","maxCollapses","maxError","preserveBoundaries","preserveUVSeams","preserveMaterialSeams","preserveSharpEdges","sharpAngleDeg"],
  "GEOMETRY.QUAD_REMESH":["target","cellSize","bandWidth","maxSamples","maxQuads","maxDistanceTests","maxRayTests","preserveSharpFeatures","featureAngleDeg"],
  "MATERIAL.ASSIGN":["target","name","baseColor","roughness","metallic"],
  "MATERIAL.TEXTURE":["uv","channel","color","radius","opacity","softness","value","hide","erase"],
  "INSPECT.RENDER":[],
  "INSPECT.COMPONENT":["target"],
  "INSPECT.GROUP":["target"],
  "VIEW.FRAME":["target"],
  "VIEW.SET_CAMERA":["alpha","beta","radius","target"],
  "AUDIT.GEOMETRY":["target"],
  "BATCH.RUN":["commands"],
  "ASSEMBLY.CREATE":["name","parts"]
 }[op];
 const unknown=Object.keys(command).filter(key=>key!=="op"&&!fields.includes(key));
 if(unknown.length)throw new TypeError(op+" does not accept field(s): "+unknown.join(", ")+".");

 if(cap.status!=="implemented")throw new Error(op+" заблокирована: "+cap.reason);
 if(op==="PROJECT.IMPORT_GLB"){
  if(typeof command.base64!=="string"||command.base64.length<100||command.base64.length>90000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(command.base64))throw new TypeError("PROJECT.IMPORT_GLB requires a valid base64 GLB payload within the 90 MB safety limit.");
  if(typeof command.name!=="string"||!command.name.trim()||command.name.length>120)throw new TypeError("PROJECT.IMPORT_GLB requires a name (1–120 characters).");
  if(command.metadata!==undefined&&(!plain(command.metadata)||JSON.stringify(command.metadata).length>1000000))throw new TypeError("PROJECT.IMPORT_GLB metadata must be a plain object within 1 MB.");
  if(command.metadata?.modelId!==undefined&&(typeof command.metadata.modelId!=="string"||! /^[a-z0-9][a-z0-9._-]{1,79}$/i.test(command.metadata.modelId)))throw new TypeError("PROJECT.IMPORT_GLB metadata.modelId must be a safe project identity.");
 }
 if(op==="PROJECT.OPEN_SHARED"){
  if(typeof command.projectId!=="string"||! /^[a-z0-9][a-z0-9._-]{1,63}$/i.test(command.projectId))throw new TypeError("PROJECT.OPEN_SHARED requires a safe shared projectId.");
  if(command.version!==undefined&&command.version!=="latest"&&(!Number.isInteger(Number(command.version))||Number(command.version)<1))throw new TypeError("PROJECT.OPEN_SHARED version must be latest or a positive integer.");
 }
 if(op==="PROJECT.CHECKPOINT.RESTORE"){
  const checkpoint=command.checkpoint;
  if(!plain(checkpoint)||checkpoint.schemaVersion!==1||typeof checkpoint.modelId!=="string"||! /^[a-z0-9][a-z0-9._-]{1,79}$/i.test(checkpoint.modelId))throw new TypeError("PROJECT.CHECKPOINT.RESTORE requires a schemaVersion 1 checkpoint with a safe modelId.");
  if(checkpoint.lowPolyBase64!==undefined&&(typeof checkpoint.lowPolyBase64!=="string"||checkpoint.lowPolyBase64.length>512000000))throw new RangeError("Checkpoint Low Poly payload exceeds the 512 MB safety limit.");
 }
 const sceneId=value=>typeof value==="string"&&/^[a-zA-Z0-9._:-]{1,160}$/.test(value);
 const sceneVector=value=>plain(value)&&["x","y","z"].every(axis=>Number.isFinite(value[axis]));
 if(op==="SCENE.OBJECT.CREATE"){
  if(!sceneId(command.objectId)||typeof command.name!=="string"||!command.name.trim()||command.name.length>160)throw new TypeError("SCENE.OBJECT.CREATE requires objectId and name.");
  if(command.parentId!==undefined&&command.parentId!==null&&!sceneId(command.parentId))throw new TypeError("SCENE.OBJECT.CREATE parentId is invalid.");
  if(command.transform!==undefined){if(!plain(command.transform))throw new TypeError("Scene transform must be an object.");for(const key of ["position","rotation","scale"])if(command.transform[key]!==undefined&&!sceneVector(command.transform[key]))throw new TypeError("Scene transform "+key+" must be finite XYZ.");if(command.transform.scale&&Object.values(command.transform.scale).some(v=>v===0))throw new RangeError("Scene object scale cannot contain zero.");}
 }
 if(["SCENE.OBJECT.RENAME","SCENE.OBJECT.DELETE","SCENE.OBJECT.TRANSFORM","SCENE.OBJECT.REPARENT"].includes(op)&&!sceneId(command.objectId))throw new TypeError(op+" requires objectId.");
 if(op==="SCENE.OBJECT.RENAME"&&(typeof command.name!=="string"||!command.name.trim()||command.name.length>160))throw new TypeError("SCENE.OBJECT.RENAME requires a name.");
 if(op==="SCENE.OBJECT.REPARENT"&&command.parentId!==undefined&&command.parentId!==null&&!sceneId(command.parentId))throw new TypeError("SCENE.OBJECT.REPARENT parentId is invalid.");
 if(op==="SCENE.OBJECT.TRANSFORM"){
  if(!plain(command.transform))throw new TypeError("SCENE.OBJECT.TRANSFORM requires transform.");
  for(const key of ["position","rotation","scale"])if(command.transform[key]!==undefined&&!sceneVector(command.transform[key]))throw new TypeError("Scene transform "+key+" must be finite XYZ.");
  if(command.transform.scale&&Object.values(command.transform.scale).some(v=>v===0))throw new RangeError("Scene object scale cannot contain zero.");
 }
 if(op==="SCENE.COMPONENT.ATTACH"){
  if(!sceneId(command.componentId)||!sceneId(command.objectId)||!["mesh","locator"].includes(command.type))throw new TypeError("SCENE.COMPONENT.ATTACH requires componentId, objectId and type mesh|locator.");
  if(command.type==="mesh"&&(typeof command.meshName!=="string"||!command.meshName.trim()))throw new TypeError("Mesh component requires exact meshName.");
  if(command.metadata!==undefined&&(!plain(command.metadata)||JSON.stringify(command.metadata).length>64000))throw new TypeError("Component metadata must be a plain object within 64 KB.");
 }
 if(op==="SCENE.COMPONENT.DETACH"&&!sceneId(command.componentId))throw new TypeError("SCENE.COMPONENT.DETACH requires componentId.");
 if(op==="SCENE.DEPENDENCY.ADD"&&(!sceneId(command.dependencyId)||!sceneId(command.from)||!sceneId(command.to)||typeof command.kind!=="string"||!command.kind.trim()))throw new TypeError("SCENE.DEPENDENCY.ADD requires dependencyId, from, to and kind.");
 if(op==="SCENE.DEPENDENCY.REMOVE"&&!sceneId(command.dependencyId))throw new TypeError("SCENE.DEPENDENCY.REMOVE requires dependencyId.");
 if(["SCENE.TRANSACTION.BEGIN","SCENE.TRANSACTION.COMMIT","SCENE.TRANSACTION.ROLLBACK"].includes(op)&&!sceneId(command.transactionId))throw new TypeError(op+" requires transactionId.");
 if(op==="SCENE.TRANSACTION.BEGIN"&&command.label!==undefined&&(typeof command.label!=="string"||command.label.length>160))throw new TypeError("Scene transaction label must be at most 160 characters.");
 if(op==="PROJECT.CREATE"){
  if(typeof command.modelId!=="string"||! /^[a-z0-9][a-z0-9._-]{1,79}$/i.test(command.modelId))throw new TypeError("PROJECT.CREATE requires a safe modelId (2–80 characters).");
  if(typeof command.name!=="string"||!command.name.trim()||command.name.length>120)throw new TypeError("PROJECT.CREATE requires a name (1–120 characters).");
 }
 if(op==="AUTHORING.REFERENCES.IMPORT_URL"){
  let url;try{url=new URL(command.url)}catch{throw new TypeError("AUTHORING.REFERENCES.IMPORT_URL requires a valid HTTPS source URL.");}
  const allowed=url.protocol==="https:"&&url.hostname==="raw.githubusercontent.com"&&url.pathname==="/desdesyo/CSS-Bot-Community/main/logs/"+(url.pathname.endsWith("/playside.png")?"playside.png":"backside.png")&&["playside.png","backside.png"].includes(url.pathname.split("/").pop());
  if(!allowed)throw new TypeError("Reference URL is outside the approved Navaja source-photo allowlist.");
  if(typeof command.name!=="string"||!command.name.trim()||command.name.length>120)throw new TypeError("Reference import requires a name up to 120 characters.");
  if(typeof command.referenceId!=="string"||! /^[a-z0-9][a-z0-9._-]{1,79}$/i.test(command.referenceId))throw new TypeError("Reference import requires a safe deterministic referenceId.");
  if(command.referenceUse!==undefined&&(typeof command.referenceUse!=="string"||command.referenceUse.length>240))throw new TypeError("referenceUse must be a string up to 240 characters.");
 }
 if(op==="AUTHORING.PLAN.CREATE"){
  if(typeof command.planId!=="string"||!command.planId.trim()||command.planId.length>100)throw new TypeError("AUTHORING.PLAN.CREATE requires planId.");
  if(typeof command.objectName!=="string"||!command.objectName.trim()||command.objectName.length>120)throw new TypeError("AUTHORING.PLAN.CREATE requires objectName.");
  if(typeof command.objectType!=="string"||!command.objectType.trim()||command.objectType.length>80)throw new TypeError("AUTHORING.PLAN.CREATE requires objectType.");
  if(!ids(command.referenceIds)||command.referenceIds.length<2||command.referenceIds.length>20||new Set(command.referenceIds).size!==command.referenceIds.length)throw new TypeError("AUTHORING.PLAN.CREATE requires 2..20 unique saved reference IDs.");
  if(command.units!==undefined&&!["metres","centimetres","millimetres"].includes(command.units))throw new TypeError("AUTHORING.PLAN.CREATE units must be metres|centimetres|millimetres.");
  if(command.coordinateFrame!==undefined){const frame=command.coordinateFrame;if(!plain(frame))throw new TypeError("coordinateFrame must be an object.");coordinateFrameAxes(frame);}
 }
 if(op==="AUTHORING.STAGE.COMPLETE"){
  if(!["references","blockout","primary-forms","details","technical-review","visual-review"].includes(command.stage))throw new TypeError("Unknown authoring stage.");
  if(typeof command.note!=="string"||command.note.trim().length<12||command.note.length>1000)throw new TypeError("AUTHORING.STAGE.COMPLETE requires a meaningful note (12..1000 characters).");
 }
 if(op==="VIEW.SET_CAMERA"){
  if(!Number.isFinite(command.alpha)||Math.abs(command.alpha)>Math.PI*8)throw new RangeError("VIEW.SET_CAMERA alpha must be finite and bounded.");
  if(!Number.isFinite(command.beta)||command.beta<0.1||command.beta>Math.PI-0.1)throw new RangeError("VIEW.SET_CAMERA beta must be between 0.1 and PI-0.1.");
  if(!Number.isFinite(command.radius)||command.radius<0.2||command.radius>100)throw new RangeError("VIEW.SET_CAMERA radius must be 0.2..100.");
  if(!plain(command.target)||!["x","y","z"].every(axis=>Number.isFinite(command.target[axis])))throw new TypeError("VIEW.SET_CAMERA target must contain finite x/y/z.");
 }
 if(op==="MODEL.ROOT.SCALE"){
  if(!plain(command.scale)||!["x","y","z"].every(axis=>Number.isFinite(command.scale[axis])&&command.scale[axis]>0))throw new TypeError("MODEL.ROOT.SCALE requires positive finite x/y/z scale values.");
  if(command.mode!==undefined&&!["absolute","relative"].includes(command.mode))throw new TypeError("MODEL.ROOT.SCALE mode must be absolute or relative.");
 }
 if(op==="MFG.REFERENCE.IMPORT"&&!["tec9-original-left","tec9-original-right"].includes(command.viewId))throw new RangeError("MFG.REFERENCE.IMPORT accepts only the two verified TEC-9 reference views.");
 if(op==="REFERENCE.ANALYZE"){
  const required=["tec9-original-left","tec9-original-right"];
  if(!plain(command.observations)||!required.every(id=>Array.isArray(command.observations[id])&&command.observations[id].length>=3&&command.observations[id].every(value=>typeof value==="string"&&value.trim().length>=12)))throw new TypeError("REFERENCE.ANALYZE requires at least three concrete observations for each verified TEC-9 view.");
  if(Object.keys(command.observations).some(id=>!required.includes(id)))throw new TypeError("REFERENCE.ANALYZE accepts only the two verified TEC-9 view IDs.");
 }
 if(op==="REFERENCE.ALIGN"){
  if(!Number.isFinite(command.lengthMm)||command.lengthMm<=0)throw new RangeError("REFERENCE.ALIGN requires a measured positive lengthMm.");
  const axes=command.axisMap;
  if(!plain(axes)||!["length","height","width"].every(key=>["x","y","z"].includes(axes[key]))||new Set(["length","height","width"].map(key=>axes[key])).size!==3)throw new TypeError("REFERENCE.ALIGN axisMap must map length, height and width to unique x/y/z axes.");
 }
 if(op==="REFERENCE.SILHOUETTE.CHECK"){
  if(!["blockout","high-poly","final"].includes(command.scope))throw new TypeError("REFERENCE.SILHOUETTE.CHECK scope must be blockout|high-poly|final.");
 }
 if(op==="REFERENCE.VERIFY"){
  const required=["tec9-original-left","tec9-original-right"];
  if(!["blockout","high-poly","final"].includes(command.scope))throw new TypeError("REFERENCE.VERIFY scope must be blockout|high-poly|final.");
  if(!Array.isArray(command.approvedViewIds)||required.some(id=>!command.approvedViewIds.includes(id))||new Set(command.approvedViewIds).size!==2)throw new TypeError("REFERENCE.VERIFY requires both verified TEC-9 views.");
  if(!plain(command.notes)||!required.every(id=>typeof command.notes[id]==="string"&&command.notes[id].trim().length>=12))throw new TypeError("REFERENCE.VERIFY requires a separate visual comparison note for each view.");
 }
 if(op==="ASSEMBLY.CREATE")compileWorldForgeAssembly(command);
 if(op==="BATCH.RUN"){
  if(!allowBatch)throw new Error("Вложенные BATCH.RUN запрещены.");
  if(!Array.isArray(command.commands)||!command.commands.length||command.commands.length>64)throw new RangeError("BATCH.RUN принимает от 1 до 64 команд.");
  command.commands.forEach(item=>validateWorldForgeCommand(item,{allowBatch:false}));
 }
 if(["PART.SELECT","GROUP.SELECT","INSPECT.COMPONENT","INSPECT.GROUP","VIEW.FRAME"].includes(op)&&!(typeof command.target==="string"&&command.target.trim()))throw new TypeError(op+" requires target.");
 if(op==="PART.BIND"){
  if(![command.partId,command.meshName,command.label].every(v=>typeof v==="string"&&v.trim()))throw new TypeError("PART.BIND requires partId, exact meshName and label.");
  if(command.aliases!==undefined&&!ids(command.aliases))throw new TypeError("PART.BIND aliases must be non-empty strings.");
 }
 if(op==="GROUP.BIND"&&(!command.groupId||!command.label||!ids(command.parts)))throw new TypeError("GROUP.BIND requires groupId, label and parts[].");
 if(op==="TRANSFORM.APPLY"){
  if(!command.target||!["local","model","world"].includes(command.space||"model"))throw new TypeError("TRANSFORM.APPLY requires target and space local|model|world.");
  if(command.position)finiteVector(command.position,"position");
  if(command.rotationDeg)finiteVector(command.rotationDeg,"rotationDeg");
  if(command.scale){finiteVector(command.scale,"scale");if(Object.values(command.scale).some(v=>v===0))throw new RangeError("Scale components cannot be zero.");}
  if(!["absolute","relative"].includes(command.mode||"absolute"))throw new TypeError("Transform mode must be absolute or relative.");
 }
 if(["GEOMETRY.WELD","GEOMETRY.FILL_HOLES","GEOMETRY.BOOLEAN","GEOMETRY.REMESH","GEOMETRY.VOXEL_REMESH","GEOMETRY.SDF_REMESH","GEOMETRY.DECIMATE","GEOMETRY.QUAD_REMESH","GEOMETRY.EXTRUDE","GEOMETRY.INSET","GEOMETRY.BRIDGE_LOOPS","GEOMETRY.LOOP_CUT"].includes(op)&&!(typeof command.target==="string"&&command.target.trim()))throw new TypeError(op+" requires target.");
 if(op==="GEOMETRY.SEPARATE"&&!(typeof command.target==="string"&&command.target.trim()))throw new TypeError(op+" requires target.");
 if(op==="GEOMETRY.SEPARATE"){if(command.maxComponents!==undefined&&(!Number.isInteger(command.maxComponents)||command.maxComponents<1||command.maxComponents>4096))throw new RangeError("maxComponents must be 1..4096.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1))throw new RangeError("maxTriangles must be positive.");}
 if(op==="GEOMETRY.SPLIT"){if(!(typeof command.target==="string"&&command.target.trim()))throw new TypeError("SPLIT requires target.");if(!Array.isArray(command.faceIndices)||!command.faceIndices.length||!command.faceIndices.every(Number.isInteger))throw new TypeError("SPLIT requires non-empty integer faceIndices.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1))throw new RangeError("maxTriangles must be positive.");}
 if(op==="GEOMETRY.JOIN"){const hasTarget=typeof command.target==="string"&&!!command.target.trim(),hasTargets=Array.isArray(command.targets)&&command.targets.length>=2&&command.targets.every(v=>typeof v==="string"&&!!v.trim());if(hasTarget===hasTargets)throw new TypeError("JOIN requires exactly one target group or targets array with at least two mesh names.");if(command.targets&&!hasTargets)throw new TypeError("JOIN targets must contain at least two non-empty mesh names.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1))throw new RangeError("maxTriangles must be positive.");}
 if(op==="GEOMETRY.WELD"){
  if(command.tolerance!==undefined&&(!Number.isFinite(command.tolerance)||command.tolerance<=0))throw new RangeError("WELD tolerance must be positive.");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("WELD maxTriangles must be 1..1000000.");
  for(const key of ["preserveUVSeams","preserveMaterialSeams"])if(command[key]!==undefined&&typeof command[key]!=="boolean")throw new TypeError("WELD "+key+" must be boolean.");
 }
 if(op==="GEOMETRY.FILL_HOLES"){
  if(!Array.isArray(command.boundaryLoop)||command.boundaryLoop.length<3||!command.boundaryLoop.every(Number.isInteger))throw new TypeError("FILL_HOLES requires an explicit boundaryLoop with at least three vertex indices.");
  if(command.planarityTolerance!==undefined&&(!Number.isFinite(command.planarityTolerance)||command.planarityTolerance<0))throw new RangeError("FILL_HOLES planarityTolerance must be non-negative.");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("FILL_HOLES maxTriangles must be 1..1000000.");
 }
 if(op==="GEOMETRY.MIRROR_APPLY"){
  if(typeof command.target!=="string"||!command.target.trim())throw new TypeError("MIRROR_APPLY requires a target mesh.");
  if(!["x","y","z"].includes(command.axis||"x"))throw new TypeError("MIRROR_APPLY axis must be x|y|z.");
  if(command.offset!==undefined&&!Number.isFinite(command.offset))throw new TypeError("MIRROR_APPLY offset must be finite.");
  if(command.tolerance!==undefined&&(!Number.isFinite(command.tolerance)||command.tolerance<=0||command.tolerance>0.01))throw new RangeError("MIRROR_APPLY tolerance must be in (0, 0.01].");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>80000))throw new RangeError("MIRROR_APPLY maxTriangles must be 1..80000.");
  if(command.name!==undefined&&(typeof command.name!=="string"||!command.name.trim()||command.name.length>120))throw new TypeError("MIRROR_APPLY name must be 1..120 characters.");
 }
 if(op==="GEOMETRY.DELETE"&&!(typeof command.target==="string"&&command.target.trim()))throw new TypeError("GEOMETRY.DELETE requires a target mesh name or all.");
 if(op==="GEOMETRY.CREATE_MESH"){
  if(typeof command.name!=="string"||!command.name.trim()||command.name.length>120)throw new TypeError("CREATE_MESH requires a non-empty name up to 120 characters.");
  if(!Array.isArray(command.positions)||command.positions.length<9||command.positions.length%3||!command.positions.every(Number.isFinite))throw new TypeError("CREATE_MESH positions must be a finite xyz array with at least three vertices.");
  const vertexCount=command.positions.length/3;
  if(vertexCount>20000||(command.maxVertices!==undefined&&(!Number.isInteger(command.maxVertices)||command.maxVertices<3||command.maxVertices>20000||vertexCount>command.maxVertices)))throw new RangeError("CREATE_MESH vertex budget exceeded (maximum 20000).");
  if(!Array.isArray(command.indices)||command.indices.length<3||command.indices.length%3||!command.indices.every(index=>Number.isInteger(index)&&index>=0&&index<vertexCount))throw new TypeError("CREATE_MESH indices must be valid triangle indices.");
  const triangleCount=command.indices.length/3;
  if(triangleCount>40000||(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>40000||triangleCount>command.maxTriangles)))throw new RangeError("CREATE_MESH triangle budget exceeded (maximum 40000).");
  if(command.uvs!==undefined&&(!Array.isArray(command.uvs)||command.uvs.length!==vertexCount*2||!command.uvs.every(Number.isFinite)))throw new TypeError("CREATE_MESH UV0 must contain two finite values per vertex.");
  if(command.colors!==undefined&&(!Array.isArray(command.colors)||command.colors.length!==vertexCount*4||!command.colors.every(value=>Number.isFinite(value)&&value>=0&&value<=1)))throw new TypeError("CREATE_MESH colors must contain RGBA values in 0..1 per vertex.");
  if(command.material!==undefined){if(!plain(command.material))throw new TypeError("CREATE_MESH material must be an object.");if(command.material.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(command.material.color))throw new TypeError("CREATE_MESH material color must be #RRGGBB.");for(const key of ["roughness","metallic"])if(command.material[key]!==undefined&&(!Number.isFinite(command.material[key])||command.material[key]<0||command.material[key]>1))throw new RangeError("CREATE_MESH material "+key+" must be 0..1.");}
  if(command.position!==undefined)finiteVector(command.position,"position");
  if(command.rotationDeg!==undefined)finiteVector(command.rotationDeg,"rotationDeg");
  if(command.groupId!==undefined&&(typeof command.groupId!=="string"||!command.groupId.trim()))throw new TypeError("CREATE_MESH groupId must be a non-empty string.");
 }
 if(op==="GEOMETRY.BOOLEAN"){
  if(!(typeof command.tool==="string"&&command.tool.trim())||command.tool===command.target)throw new TypeError("GEOMETRY.BOOLEAN requires a distinct tool mesh.");
  if(!["union","subtract","intersect"].includes(command.operation))throw new TypeError("GEOMETRY.BOOLEAN operation must be union|subtract|intersect.");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("Boolean maxTriangles must be 1..1000000.");
 }
 if(op==="GEOMETRY.REMESH"){
  if(!Number.isFinite(command.targetEdgeLength)||command.targetEdgeLength<=0)throw new RangeError("REMESH targetEdgeLength must be positive.");
  if(command.iterations!==undefined&&(!Number.isInteger(command.iterations)||command.iterations<1||command.iterations>6))throw new RangeError("REMESH iterations must be 1..6.");
  if(command.smoothing!==undefined&&(!Number.isFinite(command.smoothing)||command.smoothing<0||command.smoothing>.5))throw new RangeError("REMESH smoothing must be 0..0.5.");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("REMESH maxTriangles must be 1..1000000.");
 }
 if(op==="GEOMETRY.VOXEL_REMESH"){if(!Number.isFinite(command.voxelSize)||command.voxelSize<=0)throw new RangeError("VOXEL_REMESH voxelSize must be positive.");if(command.maxVoxels!==undefined&&(!Number.isInteger(command.maxVoxels)||command.maxVoxels<8||command.maxVoxels>2000000))throw new RangeError("VOXEL_REMESH maxVoxels must be 8..2000000.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<12||command.maxTriangles>1000000))throw new RangeError("VOXEL_REMESH maxTriangles must be 12..1000000.");if(command.maxRayTests!==undefined&&(!Number.isInteger(command.maxRayTests)||command.maxRayTests<1||command.maxRayTests>100000000))throw new RangeError("VOXEL_REMESH maxRayTests must be 1..100000000." );}
 if(["GEOMETRY.BEVEL","GEOMETRY.SUBDIVIDE","GEOMETRY.MIRROR","GEOMETRY.ARRAY","GEOMETRY.DEFORM"].includes(op)&&!command.target)throw new TypeError(op+" requires target.");
 if(op==="GEOMETRY.BEVEL"&&command.bevelMaterialIndex!==undefined&&(!Number.isInteger(command.bevelMaterialIndex)||command.bevelMaterialIndex<0))throw new TypeError("Bevel bevelMaterialIndex must be a non-negative integer.");
 if(op==="GEOMETRY.BEVEL"){if(!Number.isFinite(command.width)||command.width<=0)throw new RangeError("Bevel width must be a positive model-space distance.");if(command.segments!==undefined&&(!Number.isInteger(command.segments)||command.segments<1||command.segments>8))throw new RangeError("Bevel segments must be 1..8.");if(command.profile!==undefined&&(!Number.isFinite(command.profile)||command.profile<0||command.profile>1))throw new RangeError("Bevel profile must be 0..1.");if(command.clampOverlap!==undefined&&typeof command.clampOverlap!=="boolean")throw new TypeError("Bevel clampOverlap must be boolean.");if(command.angleThresholdDeg!==undefined&&(!Number.isFinite(command.angleThresholdDeg)||command.angleThresholdDeg<0||command.angleThresholdDeg>179))throw new RangeError("Bevel angleThresholdDeg must be 0..179.");if(command.selectedEdges!==undefined&&(!Array.isArray(command.selectedEdges)||!command.selectedEdges.length))throw new TypeError("Bevel selectedEdges must be a non-empty array of vertex-index pairs.");}
 if(op==="GEOMETRY.EXTRUDE"||op==="GEOMETRY.INSET"){if(!Array.isArray(command.faceIndices)||!command.faceIndices.length||!command.faceIndices.every(Number.isInteger))throw new TypeError(op+" faceIndices must be a non-empty array of triangle indices.");if(op==="GEOMETRY.EXTRUDE"&&(!Number.isFinite(command.distance)||Math.abs(command.distance)<1e-9))throw new RangeError("EXTRUDE distance must be finite and non-zero.");if(op==="GEOMETRY.INSET"&&(!Number.isFinite(command.width)||command.width<=0))throw new RangeError("INSET width must be positive.");if(new Set(command.faceIndices).size!==command.faceIndices.length)throw new RangeError(op+" faceIndices must not contain duplicates.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError(op+" maxTriangles must be 1..1000000.");if(op==="GEOMETRY.INSET"&&command.clampOverlap!==undefined&&typeof command.clampOverlap!=="boolean")throw new TypeError("INSET clampOverlap must be boolean.");if(op==="GEOMETRY.INSET"&&command.mode!==undefined&&!["individual","region"].includes(command.mode))throw new TypeError("INSET mode must be individual or region.");if(op==="GEOMETRY.INSET"&&command.mode==="region"&&command.faceIndices.length<2)throw new RangeError("Region Inset requires at least two selected faces.");if(op==="GEOMETRY.INSET"&&command.planarityTolerance!==undefined&&(!Number.isFinite(command.planarityTolerance)||command.planarityTolerance<=0||command.planarityTolerance>.01))throw new RangeError("planarityTolerance must be in (0, 0.01].");}
 if(op==="GEOMETRY.COMPONENT_TRANSFORM"){
  if(!(typeof command.target==="string"&&command.target.trim()))throw new TypeError("COMPONENT_TRANSFORM requires target.");
  if(!Array.isArray(command.vertexIndices)||!command.vertexIndices.length||!command.vertexIndices.every(Number.isInteger))throw new TypeError("COMPONENT_TRANSFORM vertexIndices must be a non-empty array of integer vertex indices.");
  if(new Set(command.vertexIndices).size!==command.vertexIndices.length)throw new RangeError("COMPONENT_TRANSFORM vertexIndices must not contain duplicates.");
  if(!["translate","scale","rotate"].includes(command.mode))throw new TypeError("COMPONENT_TRANSFORM mode must be translate, scale or rotate.");
  finiteVector(command.vector,"vector");
  if(command.pivot!==undefined)finiteVector(command.pivot,"pivot");
  if(command.mode==="scale"&&Object.values(command.vector).some(value=>value===0))throw new RangeError("COMPONENT_TRANSFORM scale components cannot be zero.");
  if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("COMPONENT_TRANSFORM maxTriangles must be 1..1000000.");
 }
 if(op==="GEOMETRY.LOOP_CUT"){const hasLoop=Array.isArray(command.loopEdges)&&command.loopEdges.length>=3&&command.loopEdges.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(Number.isInteger)&&pair[0]!==pair[1]);const hasSeed=Array.isArray(command.seedEdge)&&command.seedEdge.length===2&&command.seedEdge.every(Number.isInteger)&&command.seedEdge[0]!==command.seedEdge[1];if(hasLoop===hasSeed)throw new TypeError("LOOP_CUT requires exactly one of loopEdges or seedEdge.");if(command.loopEdges!==undefined&&!hasLoop)throw new TypeError("LOOP_CUT loopEdges must contain at least three integer vertex pairs.");if(command.seedEdge!==undefined&&!hasSeed)throw new TypeError("LOOP_CUT seedEdge must contain two distinct integer vertex indices.");if(command.slide!==undefined&&(!Number.isFinite(command.slide)||command.slide<-.49||command.slide>.49))throw new RangeError("LOOP_CUT slide must be between -0.49 and 0.49.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("LOOP_CUT maxTriangles must be 1..1000000.");if(command.maxLoopEdges!==undefined&&(!Number.isInteger(command.maxLoopEdges)||command.maxLoopEdges<3||command.maxLoopEdges>100000))throw new RangeError("LOOP_CUT maxLoopEdges must be 3..100000.");if(command.maxSearchStates!==undefined&&(!Number.isInteger(command.maxSearchStates)||command.maxSearchStates<1||command.maxSearchStates>2000000))throw new RangeError("LOOP_CUT maxSearchStates must be 1..2000000.");}
 if(op==="GEOMETRY.BRIDGE_LOOPS"){if(command.segments!==undefined&&(!Number.isInteger(command.segments)||command.segments<1||command.segments>16))throw new RangeError("BRIDGE_LOOPS segments must be 1..16.");if(command.twist!==undefined&&!Number.isInteger(command.twist))throw new TypeError("BRIDGE_LOOPS twist must be an integer.");for(const key of ["loopA","loopB"])if(command[key]!==undefined&&(!Array.isArray(command[key])||command[key].length<3||!command[key].every(Number.isInteger)))throw new TypeError("BRIDGE_LOOPS "+key+" must be an array of boundary vertex indices.");if(command.maxTriangles!==undefined&&(!Number.isInteger(command.maxTriangles)||command.maxTriangles<1||command.maxTriangles>1000000))throw new RangeError("BRIDGE_LOOPS maxTriangles must be 1..1000000.");if(command.maxVertices!==undefined&&(!Number.isInteger(command.maxVertices)||command.maxVertices<3||command.maxVertices>1000000))throw new RangeError("BRIDGE_LOOPS maxVertices must be 3..1000000.");}
 if(op==="GEOMETRY.SUBDIVIDE"&&(!Number.isInteger(command.levels)||command.levels<1||command.levels>3))throw new RangeError("Subdivision levels must be 1..3.");
 if(op==="GEOMETRY.DEFORM"){
  if(command.space!==undefined&&!["local","model"].includes(command.space))throw new TypeError("GEOMETRY.DEFORM space must be local|model.");
  if(!["translate","scale","rotate"].includes(command.deformMode))throw new TypeError("GEOMETRY.DEFORM requires translate|scale|rotate.");
  if(!plain(command.region)||!["box","sphere"].includes(command.region.shape))throw new TypeError("GEOMETRY.DEFORM requires a box or sphere region.");
  if(command.region.shape==="box"){finiteVector(command.region.min,"region.min");finiteVector(command.region.max,"region.max");if(["x","y","z"].some(k=>command.region.min[k]>=command.region.max[k]))throw new RangeError("Region min must be below max on all axes.");}
  if(command.region.shape==="sphere"){finiteVector(command.region.center,"region.center");if(!(Number.isFinite(command.region.radius)&&command.region.radius>0))throw new RangeError("Sphere radius must be positive.");}
  finiteVector(command.vector,"vector");
  if(command.deformMode==="scale"&&Object.values(command.vector).some(v=>v<=0))throw new RangeError("Deformation scale factors must be positive.");
  if(command.pivot)finiteVector(command.pivot,"pivot");
  if(!Number.isFinite(command.falloff)||command.falloff<0)throw new RangeError("Falloff must be a non-negative model-space distance.");
 }
 if(["GEOMETRY.MIRROR","GEOMETRY.ARRAY"].includes(op)&&!["x","y","z"].includes(command.axis))throw new TypeError(op+" requires axis x|y|z.");
 if(op==="GEOMETRY.ARRAY"&&(!Number.isInteger(command.count)||command.count<2||command.count>32||!Number.isFinite(command.spacing)||command.spacing===0))throw new RangeError("ARRAY requires count 2..32 and non-zero spacing.");
 if(op==="MATERIAL.TEXTURE"){
  if(!plain(command.uv)||!Number.isFinite(command.uv.x)||!Number.isFinite(command.uv.y)||command.uv.x<0||command.uv.x>1||command.uv.y<0||command.uv.y>1)throw new TypeError("MATERIAL.TEXTURE uv must contain x/y in 0..1.");
  if(!["albedo","ao","roughness","metallic","mask"].includes(command.channel||"albedo"))throw new TypeError("MATERIAL.TEXTURE channel must be albedo|ao|roughness|metallic|mask.");
  if(command.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(command.color))throw new TypeError("MATERIAL.TEXTURE color must be #RRGGBB.");
  if(command.radius!==undefined&&(!Number.isFinite(command.radius)||command.radius<1||command.radius>256))throw new RangeError("MATERIAL.TEXTURE radius must be 1..256 pixels.");
  if(command.opacity!==undefined&&(!Number.isFinite(command.opacity)||command.opacity<0||command.opacity>1))throw new RangeError("MATERIAL.TEXTURE opacity must be 0..1.");
  if(command.softness!==undefined&&(!Number.isFinite(command.softness)||command.softness<0||command.softness>1))throw new RangeError("MATERIAL.TEXTURE softness must be 0..1.");
  if(["ao","roughness","metallic"].includes(command.channel||"albedo")&&(!Number.isFinite(command.value)||command.value<0||command.value>1))throw new RangeError("PBR channel value must be 0..1.");
  if(command.hide!==undefined&&typeof command.hide!=="boolean")throw new TypeError("MATERIAL.TEXTURE hide must be boolean.");
  if(command.erase!==undefined&&typeof command.erase!=="boolean")throw new TypeError("MATERIAL.TEXTURE erase must be boolean.");
 }
 if(op==="MATERIAL.ASSIGN"){
  if(!command.target||typeof command.name!=="string"||!command.name.trim())throw new TypeError("MATERIAL.ASSIGN requires target and material name.");
  if(!/^#[0-9a-f]{6}$/i.test(command.baseColor||""))throw new TypeError("Material baseColor must be #RRGGBB.");
  if(!Number.isFinite(command.roughness)||command.roughness<0||command.roughness>1||!Number.isFinite(command.metallic)||command.metallic<0||command.metallic>1)throw new RangeError("Roughness and metallic must be in 0..1.");
 }
 return {ok:true,op,capability:cap};
}

export function createWorldForgeCommandManifest(modelId,stored=null){
 if(typeof modelId!=="string"||!modelId.trim())throw new TypeError("A model ID is required for a command manifest.");
 const source=plain(stored)?stored:{};
 const coordinateFrame=source.coordinateFrame||{right:"+X",up:"+Y",forward:"+Z",units:"metres"};coordinateFrameAxes(coordinateFrame);
 return {schema:WORLDFORGE_COMMAND_SCHEMA,version:WORLDFORGE_COMMAND_DB_VERSION,modelId,revision:Number.isInteger(source.revision)?source.revision:1,coordinateFrame,parts:Array.isArray(source.parts)?source.parts:[],groups:Array.isArray(source.groups)?source.groups:[],updatedAt:Date.now()};
}
