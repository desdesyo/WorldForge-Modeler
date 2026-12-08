import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldForgeValidationReport, classifyWorldForgeChanges, selectWorldForgeChecks } from './worldforge-remaster-qa.mjs';

test('QA report identifies stage, level, source and affected entities',()=>{
 const report=createWorldForgeValidationReport({stage:'3',level:'assembly',subject:'bridge join',passed:false,sourceIds:['drawing-1'],entityIds:['bridge'],issues:['gap detected']});
 assert.equal(report.format,'solo-worldforge-validation-report');
 assert.deepEqual(report.issues,[{code:'validation-failed',message:'gap detected'}]);
});
test('change classifier maps files to responsible QA level and leaves unrelated paths unassigned',()=>{
 const result=classifyWorldForgeChanges(['engine/v2/worldforge-blueprint.mjs','engine/v2/worldforge-runtime-adapter.mjs','README.md']);
 assert.deepEqual(result.checks.map(x=>x.id),['blueprint','runtime']);
 assert.deepEqual(result.unmatched,['README.md']);
});
test('incremental dependency plan includes downstream assembly/runtime checks only when upstream changes require them',()=>{
 const plan=selectWorldForgeChecks(['engine/v2/worldforge-cartography.mjs']);
 assert.deepEqual(plan.checks,['cartography','assembly','runtime']);
 assert.deepEqual(plan.levels,['geometry','assembly','runtime']);
});
test('unrelated changes do not schedule WorldForge checks',()=>{
 assert.deepEqual(selectWorldForgeChecks(['README.md','docs/notes.md']).checks,[]);
});
