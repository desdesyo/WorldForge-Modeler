// WorldForge persistent learning and cross-model quality rules.
// This is a deterministic rules/evidence layer, not neural-network weight training.
export const WORLD_FORGE_LEARNING_VERSION = 1;
export const WORLD_FORGE_LEARNING_DB = 'solo-worldforge-learning-v1';

const freeze = value => {
  if(value && typeof value === 'object' && !Object.isFrozen(value)){
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
  }
  return value;
};
const text = value => String(value ?? '').trim();
const finite = Number.isFinite;

export const WORLD_FORGE_REFERENCE_CASES = freeze([
  freeze({ id:'legacy-antique-casket-key', name:'Старинный ключ', role:'immutable-training-reference', preserve:['правильная ориентация кольца','читаемый игровой масштаб'], lessons:['scale-legibility','ring-proportion','silhouette-at-distance'], defects:['вторая версия кольца слишком мала; ключ почти исчезает в обычном масштабе'] }),
  freeze({ id:'legacy-forest-stump-diorama', name:'Лесной пенёк', role:'immutable-training-reference', preserve:['принятый характер травы'], lessons:['closed-wood-geometry','joined-growth-rings','non-primitive-wood-detail'], defects:['дырявая геометрия пня','разрывы между торцами ствола и кольцами','примитивные кольца с круглым отверстием'] }),
  freeze({ id:'handle-positive-reference', name:'Ручка · положительный пример', role:'positive-training-reference', preserve:['правильные размеры и посадка колец'], lessons:['local-host-profile-fit','repeatable-positive-result'], defects:[] }),
  freeze({ id:'legacy-solo-ga-neon-sign', name:'Табличка SOLO:WG / неоновая вывеска', role:'immutable-training-reference', preserve:['фиолетовая цветовая составляющая','читаемость названия'], lessons:['preserve-positive-features','remove-occlusion-without-colour-loss','control-specular-highlights'], defects:['серая стена перекрывала обзор','сильные блики','после исправления исчез фиолетовый цвет'] }),
  freeze({ id:'gaming-monitor', name:'Игровой монитор', role:'immutable-training-reference', preserve:['удачный фронтальный вид'], lessons:['all-side-construction','real-ventilation-openings','opaque-enclosure','no-floating-detail'], defects:['сзади и по бокам корпус прозрачный','отверстия динамиков имитировались отдельными кольцами'] }),
  freeze({ id:'car-wheel', name:'Автомобильное колесо', role:'immutable-training-reference', preserve:['удачный общий силуэт и вид издали'], lessons:['solid-tyre-carcass','tread-to-tyre-union','closeup-integrity','opaque-rubber'], defects:['полупрозрачная камера','протекторы отделены от шины и висят в воздухе'] }),
  freeze({ id:'tarrhun-bottle', name:'Бутылка тархуна', role:'positive-training-reference', preserve:['реалистичное стекло','переливы и отражения','натуральная жидкость'], lessons:['flat-liquid-surface','readable-text-orientation','preserve-material-strength'], defects:['поверхность жидкости искусственно округлена','надпись зеркальная'] }),
  freeze({ id:'cat-figurine', name:'Кошка', role:'immutable-training-reference', preserve:['анатомическая читаемость силуэта'], lessons:['opaque-organic-geometry','opaque-organic-appearance','anatomical-whisker-origin','no-procedural-primitive-substitution'], defects:['пользователь отметил полупрозрачный/стеклянно-металлический вид; alpha-аудит сам по себе не подтверждает и не исключает такой визуальный дефект','усы выходят из морды в неправильном направлении'] })
]);

export const WORLD_FORGE_LEARNING_RULES = freeze([
  freeze({id:'WF-LEARN-001',category:'geometry',title:'Полноценная геометрия со всех сторон',severity:'critical',appliesTo:['all'],instruction:'Модель должна быть конструктивно полноценной сзади, по бокам, сверху и снизу. Не ограничиваться фронтальной декорацией.',checks:['14-view inspection','side/rear/top/bottom close-ups']}),
  freeze({id:'WF-LEARN-002',category:'materials',title:'Непредусмотренная прозрачность запрещена',severity:'critical',appliesTo:['all'],instruction:'Непрозрачные материалы и корпуса должны оставаться непрозрачными. Прозрачность допустима только для физически прозрачных материалов и явно обозначенных слоёв.',checks:['material alpha','transparency mode','alpha texture flags','close-up seam inspection']}),
  freeze({id:'WF-LEARN-003',category:'geometry',title:'Соединение конструктивных деталей',severity:'critical',appliesTo:['all'],instruction:'Детали, которые по конструкции должны быть соединены, должны реально соприкасаться/перекрываться корректно и не висеть отдельно. Раздельные меши допустимы, если их посадка конструктивно обоснована.',checks:['component bounds','contact/fit review','oblique close-ups']}),
  freeze({id:'WF-LEARN-004',category:'geometry',title:'Кольца и рёбра подгонять по локальному профилю',severity:'high',appliesTo:['all'],instruction:'Радиус каждого кольца, ребра, шва и канавки вычислять по реальному профилю несущей детали в конкретной точке. Запрещены плавающие торусы и универсальный фиксированный радиус.',checks:['local host radius','front/side/oblique fit']}),
  freeze({id:'WF-LEARN-005',category:'scale',title:'Игровой масштаб и читаемость',severity:'critical',appliesTo:['all'],instruction:'Проверять габариты относительно заданного масштаба сцены и читаемость силуэта на обычной игровой дистанции. Не уменьшать объект при исправлении отдельной детали.',checks:['expected world bounds','default-distance visibility','silhouette test']}),
  freeze({id:'WF-LEARN-006',category:'geometry',title:'Не имитировать конструкцию случайными примитивами',severity:'high',appliesTo:['all'],instruction:'Отверстия должны быть отверстиями, вентиляция — конструктивной перфорацией/решёткой, годовые кольца — частью торца древесины, протектор — частью шины. Декоративные кольца не заменяют реальную геометрию.',checks:['negative-space inspection','component attachment','reference comparison']}),
  freeze({id:'WF-LEARN-007',category:'materials',title:'Сохранять принятые цветовые и оптические достоинства',severity:'critical',appliesTo:['all'],instruction:'Исправление дефекта не должно удалять принятые цвета, оттенки, отражения, материалы или другие положительные характеристики. До изменения зафиксировать, что обязано сохраниться.',checks:['before/after colour sampling','material inventory','preserved-feature checklist']}),
  freeze({id:'WF-LEARN-008',category:'reference',title:'Ориентация текста и плоских поверхностей',severity:'high',appliesTo:['all'],instruction:'Текст должен читаться правильно с назначенной стороны. Поверхности жидкостей в спокойной бутылке должны быть горизонтальными и ровными, если физика/сцена не требует иного.',checks:['front/back text orientation','surface normal and planarity']}),
  freeze({id:'WF-LEARN-009',category:'geometry',title:'Анатомическая привязка органических деталей',severity:'high',appliesTo:['organic'],instruction:'Усы, уши, пальцы, хвосты и другие органические детали должны выходить из анатомически правильных мест и иметь правдоподобное направление. Не строить их как случайно торчащие трубки.',checks:['anatomical landmark fit','multi-view silhouette']}),
  freeze({id:'WF-LEARN-010',category:'workflow',title:'Процедурная генерация не является универсальным решением',severity:'high',appliesTo:['all'],instruction:'Выбирать метод по форме и доказательствам: параметрическое/полигональное моделирование, скульптинг, фотограмметрия или процедурные операции. Не использовать процедурные примитивы как замену сложной конструкции.',checks:['method justification','reference coverage','hidden-surface uncertainty']}),
  freeze({id:'WF-LEARN-011',category:'workflow',title:'Повтор дефекта считается регрессией обучения',severity:'critical',appliesTo:['all'],instruction:'Если уже известный дефект повторился в новом объекте, регистрировать регрессию правила и исправлять генератор/пайплайн, а не только текущий объект.',checks:['historical rule matching','repeat-defect registry']}),
  freeze({id:'WF-LEARN-012',category:'qa',title:'Красивый один ракурс не является приёмкой',severity:'critical',appliesTo:['all'],instruction:'Проверять реальные экспортируемые меши со всех сторон и крупным планом. Синтаксис, полигональный бюджет и красивый фронт не доказывают качество.',checks:['14 rendered views','close-ups','GLB round-trip','human visual acceptance']}),
  freeze({id:'WF-LEARN-013',category:'workflow',title:'Эталоны и принятые достоинства неизменяемы',severity:'critical',appliesTo:['all'],instruction:'Объекты, обозначенные как обучающие референсы или принятые без переделки, сохранять неизменными. Уроки переносить на новые кандидаты; исходник не перезаписывать.',checks:['source hash/version','candidate-only edits','rollback pointer']}),
  freeze({id:'WF-LEARN-014',category:'materials',title:'Визуальная непрозрачность и класс материала должны соответствовать назначению',severity:'high',appliesTo:['all'],instruction:'Alpha=1 не гарантирует правильный визуальный вид. Высокий metallic и низкая roughness могут придавать органическим объектам стеклянно-металлический вид; проверять PBR, толщину и целостность оболочки в нейтральном свете. Не подменять шерсть/кожу металлической поверхностью без явного задания статуэтки.',checks:['alpha/transparency flags','metallic/roughness vs intended material','neutral-light close-ups','shell continuity']})
]);

const CATEGORY_RULES = freeze({
  geometry:['WF-LEARN-001','WF-LEARN-003','WF-LEARN-004','WF-LEARN-006','WF-LEARN-009'],
  materials:['WF-LEARN-002','WF-LEARN-007','WF-LEARN-014'],
  scale:['WF-LEARN-005'],
  reference:['WF-LEARN-007','WF-LEARN-008','WF-LEARN-013'],
  organic:['WF-LEARN-001','WF-LEARN-002','WF-LEARN-003','WF-LEARN-009','WF-LEARN-010','WF-LEARN-014'],
  workflow:['WF-LEARN-010','WF-LEARN-011','WF-LEARN-013'],
  qa:['WF-LEARN-001','WF-LEARN-002','WF-LEARN-003','WF-LEARN-005','WF-LEARN-012','WF-LEARN-013']
});

export function getWorldForgeReferenceCase(modelId) {
  return WORLD_FORGE_REFERENCE_CASES.find(item => item.id === text(modelId)) || null;
}

export function buildWorldForgeLearningBrief({modelId='', objectClass='all', task='', preserveReference=true, feedback=[]}={}) {
  const relevantIds = new Set(['WF-LEARN-001','WF-LEARN-002','WF-LEARN-003','WF-LEARN-005','WF-LEARN-007','WF-LEARN-010','WF-LEARN-011','WF-LEARN-012','WF-LEARN-013','WF-LEARN-014']);
  for (const id of CATEGORY_RULES[objectClass] || []) relevantIds.add(id);
  const reference = getWorldForgeReferenceCase(modelId);
  const rules = WORLD_FORGE_LEARNING_RULES.filter(rule => relevantIds.has(rule.id));
  const lessons = (feedback || []).filter(item => !item.modelId || item.modelId === modelId || item.category === objectClass).slice(-20);
  return {
    version: WORLD_FORGE_LEARNING_VERSION,
    modelId: text(modelId),
    referenceRole: reference?.role || null,
    preserveReference: !!preserveReference,
    task: text(task),
    referenceLessons: reference ? [...reference.lessons] : [],
    preserve: preserveReference && reference ? [...reference.preserve] : [],
    rules: rules.map(rule => ({id:rule.id,title:rule.title,severity:rule.severity,instruction:rule.instruction,checks:[...rule.checks]})),
    priorFeedback: lessons.map(item => ({id:item.id,modelId:item.modelId,category:item.category,severity:item.severity,observation:item.observation,expected:item.expected,ruleIds:item.ruleIds||[]})),
    mandatoryInstruction: [
      'Сначала изучить конструкцию и референсы, затем выбрать подходящий метод моделирования.',
      'Не повторять ни один известный дефект из базы знаний.',
      'Не ухудшать принятые достоинства при устранении дефектов.',
      'Не выдавать декоративную имитацию за реальную конструкцию.',
      'Проверять итоговый экспортируемый объект со всех сторон и вблизи.'
    ].join(' ')
  };
}

export function normalizeWorldForgeFeedback(input={}) {
  const observation = text(input.observation || input.defect);
  if (observation.length < 8) throw new TypeError('Опишите дефект минимум восемью символами.');
  const category = ['geometry','materials','scale','reference','organic','workflow','qa'].includes(input.category) ? input.category : 'geometry';
  const modelId = text(input.modelId || 'unspecified');
  const ruleIds = [...new Set([...(CATEGORY_RULES[category] || []), ...(Array.isArray(input.ruleIds) ? input.ruleIds : [])])];
  return {
    id: text(input.id) || 'wf-feedback-' + Date.now().toString(36),
    modelId,
    category,
    severity: ['critical','high','medium','low'].includes(input.severity) ? input.severity : 'high',
    observation,
    expected: text(input.expected),
    ruleIds,
    createdAt: text(input.createdAt) || new Date().toISOString(),
    status: 'recorded-user-feedback',
    source: 'worldforge-universal-modeler'
  };
}

export function evaluateWorldForgeLearning({meshes=[], geometryReport=null, materialReport=null, visualReport=null, modelId='', objectClass='all', expectedBounds=null, preservedFeatures=[], actualFeatures=[]}={}) {
  const blockers=[], warnings=[], matchedRules=new Set(), violations=[];
  const materials=[...new Set((meshes||[]).map(mesh=>mesh?.material).filter(Boolean))];
  const transparentName=/glass|clear|translucent|crystal|liquid|water|juice|fluid|lens|bubble|transparent|refraction|soda/i;
  let unexpectedTransparent=0;
  for(const material of materials){
    const alpha=finite(material.alpha)?material.alpha:1;
    const metadata=material.metadata?.worldForge || material.metadata || {};
    const intentional=metadata.intentionalTransparency===true || metadata.materialRole==='glass' || metadata.materialRole==='liquid' || transparentName.test(String(material.name||''));
    const textureAlpha=material.useAlphaFromAlbedoTexture===true && !intentional;
    const transparent=(alpha<.985 || material.transparencyMode===2 || textureAlpha) && !intentional;
    if(transparent){
      unexpectedTransparent++;
      blockers.push('Непредусмотренная прозрачность: '+String(material.name||'безымянный материал')+' (alpha '+alpha.toFixed(2)+').');
      violations.push({ruleId:'WF-LEARN-002',material:String(material.name||'unnamed'),alpha});
      matchedRules.add('WF-LEARN-002');
    }
  }
  if(materialReport?.blockers?.length){
    for(const item of materialReport.blockers){if(!blockers.includes(item))blockers.push(item);}
    matchedRules.add('WF-LEARN-002');
  }
  if(objectClass==='organic'){
    const overlyMetallic=materials.filter(material=>finite(material.metallic)&&material.metallic>.6&&finite(material.roughness)&&material.roughness<.4);
    if(overlyMetallic.length){
      warnings.push('Органический объект имеет выраженный металлический/глянцевый PBR-вид ('+overlyMetallic.map(material=>String(material.name||'material')).join(', ')+'); проверь, что это соответствует заданию, и исключи стеклянное впечатление от отражений/тонкой геометрии.');
      matchedRules.add('WF-LEARN-014');
    }
  }
  const audits=geometryReport?.audits||[];
  for(let i=0;i<audits.length;i++){
    const audit=audits[i],mesh=meshes[i],expectedClosed=mesh?.metadata?.worldForge?.expectedClosed===true || mesh?.metadata?.worldForge?.closedShell===true;
    if(!audit?.valid || audit?.nonManifoldEdges>0){
      blockers.push('Геометрия меша '+(mesh?.name||i+1)+' не проходит структурную проверку.');
      violations.push({ruleId:'WF-LEARN-001',mesh:mesh?.name||String(i+1),audit});
      matchedRules.add('WF-LEARN-001');
    }
    if(expectedClosed && audit?.boundaryEdges>0){
      blockers.push('Меш '+(mesh?.name||i+1)+' должен быть замкнут: '+audit.boundaryEdges+' открытых рёбер.');
      matchedRules.add('WF-LEARN-001');
    } else if(audit?.boundaryEdges>0){
      warnings.push('Меш '+(mesh?.name||i+1)+': '+audit.boundaryEdges+' открытых рёбер; классифицировать как реальное отверстие или дефект сканирования.');
    }
  }
  if(visualReport){
    if(visualReport.viewCount < (visualReport.requiredViewCount || 14)){
      blockers.push('Недостаточно проверенных ракурсов: '+visualReport.viewCount+'/'+(visualReport.requiredViewCount||14)+'.');
      matchedRules.add('WF-LEARN-012');
    }
    if(visualReport.blockers?.length){
      for(const item of visualReport.blockers)if(!blockers.includes(item))blockers.push(item);
      matchedRules.add('WF-LEARN-012');
    }
  } else {
    warnings.push('Многоракурсная визуальная приёмка ещё не выполнена.');
  }
  if(expectedBounds){
    const actual=meshes.reduce((bounds,mesh)=>{
      mesh.computeWorldMatrix?.(true);mesh.refreshBoundingInfo?.();
      const box=mesh.getBoundingInfo?.()?.boundingBox;if(!box)return bounds;
      const lo=box.minimumWorld,hi=box.maximumWorld;
      for(let i=0;i<3;i++){const low=[lo.x,lo.y,lo.z][i],high=[hi.x,hi.y,hi.z][i];bounds.min[i]=Math.min(bounds.min[i],low);bounds.max[i]=Math.max(bounds.max[i],high);}
      return bounds;
    },{min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
    const expected=Array.isArray(expectedBounds)?expectedBounds:[expectedBounds.x,expectedBounds.y,expectedBounds.z];
    const measured=actual.min.map((v,i)=>actual.max[i]-v);
    if(expected.length===3 && expected.every(v=>finite(v)&&v>0) && measured.every(v=>finite(v)&&v>0)){
      const ratios=measured.map((v,i)=>v/expected[i]);
      if(ratios.some(v=>v<.8||v>1.25)){
        blockers.push('Масштаб модели не соответствует контракту: '+ratios.map(v=>v.toFixed(2)+'×').join(', ')+'.');
        matchedRules.add('WF-LEARN-005');
      }
    }
  }
  const missingPreserved=preservedFeatures.filter(feature=>!actualFeatures.includes(feature));
  if(missingPreserved.length){
    blockers.push('Потеряны обязательные принятые характеристики: '+missingPreserved.join(', ')+'.');
    matchedRules.add('WF-LEARN-007');
  }
  if(!visualReport)matchedRules.add('WF-LEARN-012');
  const score=Math.max(0,100-blockers.length*20);
  const reference=getWorldForgeReferenceCase(modelId);
  if(reference)warnings.push('Контрольный эталон «'+reference.name+'» защищён от перезаписи; уроки применяются к новым кандидатам.');
  warnings.push('Смысловое сходство, анатомия и правильность скрытой конструкции требуют ручной проверки по референсам; пиксельные метрики не доказывают их.');
  return {
    version:WORLD_FORGE_LEARNING_VERSION,modelId:text(modelId),score,scoreMeaning:'technical rule compliance only; not artistic acceptance',passed:blockers.length===0,
    blockers,warnings,violations,matchedRules:[...matchedRules],
    appliedRuleCount:WORLD_FORGE_LEARNING_RULES.length,
    requiresHumanReview:true,referenceProtected:!!reference,
    summary:'правил '+WORLD_FORGE_LEARNING_RULES.length+' · сработало '+matchedRules.size+' · блокировок '+blockers.length+' · предупреждений '+warnings.length
  };
}

export function createWorldForgeLearningStore({indexedDBImpl=globalThis.indexedDB}={}) {
  if(!indexedDBImpl){
    const feedback=[];
    return Promise.resolve({
      persistent:false,
      async addFeedback(item){const normalized=normalizeWorldForgeFeedback(item);feedback.push(normalized);return normalized;},
      async listFeedback(){return feedback.slice().sort((a,b)=>a.createdAt.localeCompare(b.createdAt));},
      async close(){}
    });
  }
  return new Promise((resolve,reject)=>{
    const request=indexedDBImpl.open(WORLD_FORGE_LEARNING_DB,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('feedback'))db.createObjectStore('feedback',{keyPath:'id'});
    };
    request.onerror=()=>reject(request.error||new Error('Не удалось открыть базу обучения WorldForge.'));
    request.onsuccess=()=>{
      const db=request.result;
      resolve({
        persistent:true,
        addFeedback(item){const normalized=normalizeWorldForgeFeedback(item);return new Promise((res,rej)=>{const tx=db.transaction('feedback','readwrite');tx.objectStore('feedback').put(normalized);tx.oncomplete=()=>res(normalized);tx.onerror=()=>rej(tx.error);});},
        listFeedback(){return new Promise((res,rej)=>{const tx=db.transaction('feedback','readonly'),request=tx.objectStore('feedback').getAll();request.onsuccess=()=>res((request.result||[]).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)));request.onerror=()=>rej(request.error);});},
        close(){db.close();}
      });
    };
  });
}
