import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_FORGE_LEARNING_VERSION, WORLD_FORGE_REFERENCE_CASES, WORLD_FORGE_LEARNING_RULES,
  getWorldForgeReferenceCase, buildWorldForgeLearningBrief, normalizeWorldForgeFeedback,
  evaluateWorldForgeLearning, createWorldForgeLearningStore
} from './worldforge-learning-system.mjs';

function mockMesh(name='opaque-body', material={name:'paint',alpha:1,transparencyMode:0}) {
  return {
    name, material,
    metadata:{worldForge:{}},
    computeWorldMatrix(){}, refreshBoundingInfo(){},
    getBoundingInfo(){return {boundingBox:{minimumWorld:{x:0,y:0,z:0},maximumWorld:{x:1,y:1,z:1}}}}
  };
}
const validGeometry={audits:[{valid:true,nonManifoldEdges:0,boundaryEdges:0}]};

test('learning rules and immutable reference set are versioned and cover all eight user review objects',()=>{
  assert.equal(WORLD_FORGE_LEARNING_VERSION,1);
  assert.equal(WORLD_FORGE_REFERENCE_CASES.length,8);
  assert.ok(Object.isFrozen(WORLD_FORGE_REFERENCE_CASES));
  assert.ok(Object.isFrozen(WORLD_FORGE_REFERENCE_CASES[0].lessons),'nested reference data must also be immutable');
  assert.ok(getWorldForgeReferenceCase('cat-figurine').defects.some(item=>item.includes('полупрозрач')));
  assert.ok(WORLD_FORGE_REFERENCE_CASES.every(item=>item.role.includes('reference')));
  for(const id of ['legacy-antique-casket-key','legacy-forest-stump-diorama','handle-positive-reference','legacy-solo-ga-neon-sign','gaming-monitor','car-wheel','tarrhun-bottle','cat-figurine']) {
    assert.ok(getWorldForgeReferenceCase(id), 'missing immutable learning case '+id);
  }
  assert.ok(WORLD_FORGE_LEARNING_RULES.length>=12);
});

test('learning brief applies cross-object rules and keeps accepted reference traits',()=>{
  const brief=buildWorldForgeLearningBrief({modelId:'gaming-monitor',objectClass:'geometry',task:'improve enclosure'});
  assert.equal(brief.referenceRole,'immutable-training-reference');
  assert.ok(brief.preserve.includes('удачный фронтальный вид'));
  assert.ok(brief.rules.some(rule=>rule.id==='WF-LEARN-002'));
  assert.ok(brief.rules.some(rule=>rule.id==='WF-LEARN-003'));
  const catBrief=buildWorldForgeLearningBrief({modelId:'cat-figurine',objectClass:'organic'});
  assert.ok(catBrief.rules.some(rule=>rule.id==='WF-LEARN-009'));
  assert.match(brief.mandatoryInstruction,/Не повторять/);
});

test('feedback normalization persists category-derived rules and rejects empty observations',()=>{
  const item=normalizeWorldForgeFeedback({id:'feedback-1',modelId:'cat-figurine',category:'organic',observation:'Усы выходят из морды в неправильном направлении',expected:'Усы должны начинаться на усовых подушечках',severity:'critical'});
  assert.equal(item.id,'feedback-1');
  assert.equal(item.severity,'critical');
  assert.ok(item.ruleIds.includes('WF-LEARN-009'));
  assert.throws(()=>normalizeWorldForgeFeedback({observation:'bad'}),/восемью символами/);
});

test('intentional translucent and clear polymers are allowed while opaque alpha remains blocked',()=>{
  const meshes=[
    mockMesh('barrel',{name:'Barrel · translucent deep cobalt polymer',alpha:.58,transparencyMode:2}),
    mockMesh('refill',{name:'Refill tube · clear polymer',alpha:.42,transparencyMode:2})
  ];
  const report=evaluateWorldForgeLearning({meshes,geometryReport:{audits:[{valid:true,nonManifoldEdges:0,boundaryEdges:0},{valid:true,nonManifoldEdges:0,boundaryEdges:0}]}});
  assert.equal(report.passed,true);
  assert.equal(report.score,100);
  assert.equal(report.scoreMeaning,'technical rule compliance only; not artistic acceptance');
  assert.equal(report.blockers.length,0);
});

test('non-blocking open-edge warnings do not collapse the technical compliance score',()=>{
  const report=evaluateWorldForgeLearning({meshes:[mockMesh()],geometryReport:{audits:[{valid:true,nonManifoldEdges:0,boundaryEdges:8800}]}});
  assert.equal(report.passed,true);
  assert.equal(report.score,100);
  assert.ok(report.warnings.some(item=>item.includes('8800 открытых рёбер')));
});

test('unintended transparency is a hard blocker while named glass/liquid materials are allowed',()=>{
  const meshes=[
    mockMesh('body',{name:'opaque-body',alpha:.82,transparencyMode:2}),
    mockMesh('glass',{name:'bottle-glass',alpha:.42,transparencyMode:2})
  ];
  const report=evaluateWorldForgeLearning({meshes,geometryReport:validGeometry,modelId:'tarrhun-bottle'});
  assert.equal(report.passed,false);
  assert.ok(report.blockers.some(item=>item.includes('Непредусмотренная прозрачность')));
  assert.ok(report.matchedRules.includes('WF-LEARN-002'));
});

test('organic models flag metallic PBR that can read as glassy or translucent',()=>{
  const mesh=mockMesh('Cat bronze',{name:'Cat bronze',alpha:1,metallic:.72,roughness:.31});
  const report=evaluateWorldForgeLearning({meshes:[mesh],geometryReport:validGeometry,modelId:'cat-figurine',objectClass:'organic'});
  assert.equal(report.passed,true);
  assert.equal(report.score,100);
  assert.ok(report.matchedRules.includes('WF-LEARN-014'));
  assert.ok(report.warnings.some(item=>item.includes('металлический/глянцевый PBR-вид')));
});

test('non-manifold geometry and explicitly closed shells are blocked',()=>{
  const mesh=mockMesh();mesh.metadata.worldForge.expectedClosed=true;
  const report=evaluateWorldForgeLearning({meshes:[mesh],geometryReport:{audits:[{valid:false,nonManifoldEdges:2,boundaryEdges:3}]}});
  assert.equal(report.passed,false);
  assert.ok(report.blockers.some(item=>item.includes('должен быть замкнут')));
});

test('14-view gate, scale contract and preservation contract block regression',()=>{
  const report=evaluateWorldForgeLearning({
    meshes:[mockMesh()],
    geometryReport:validGeometry,
    visualReport:{viewCount:8,requiredViewCount:14,blockers:[]},
    expectedBounds:[2,1,1],
    preservedFeatures:['violet-accent','clear-label'],
    actualFeatures:['clear-label']
  });
  assert.equal(report.passed,false);
  assert.ok(report.blockers.some(item=>item.includes('ракурсов')));
  assert.ok(report.blockers.some(item=>item.includes('Масштаб')));
  assert.ok(report.blockers.some(item=>item.includes('фиолетовый')||item.includes('violet-accent')));
});

test('a complete structural/material/view report passes but still requires human semantic review',()=>{
  const report=evaluateWorldForgeLearning({
    meshes:[mockMesh()],
    geometryReport:validGeometry,
    materialReport:{blockers:[]},
    visualReport:{viewCount:14,requiredViewCount:14,blockers:[]}
  });
  assert.equal(report.passed,true);
  assert.equal(report.requiresHumanReview,true);
  assert.match(report.warnings.join(' '),/ручной проверки/);
});

test('IndexedDB-less fallback keeps user feedback for the session',async()=>{
  const store=await createWorldForgeLearningStore({indexedDBImpl:null});
  assert.equal(store.persistent,false);
  await store.addFeedback({id:'memory-1',modelId:'car-wheel',category:'geometry',observation:'Протектор оторван от корпуса шины'});
  const records=await store.listFeedback();
  assert.equal(records.length,1);
  assert.equal(records[0].modelId,'car-wheel');
});
