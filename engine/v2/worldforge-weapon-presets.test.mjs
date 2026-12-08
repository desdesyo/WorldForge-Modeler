import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./worldforge-weapon-presets.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('./worldforge.html',import.meta.url),'utf8');

test('MP5 preset is a static, selectable assembly with documented semi-auto configuration',()=>{
 assert.match(source,/mp5-semi-auto-game-prop/);
 assert.match(source,/SAFE \/ SEMI/);
 assert.match(source,/functional:\s*false/);
 assert.match(source,/return \{root,meshes:\[root,\.\.\.parts\]/);
 assert.match(source,/assemblyPart:true/);
});
test('MP5 visual assembly includes receiver, handguard, barrel, sights, stock, grip and magazine',()=>{
 for(const part of ['Receiver shell','Handguard body','Barrel','Front sight tower','Rear diopter drum','Stock shoulder pad','Pistol grip body','Curved steel magazine'])assert.ok(source.includes(part),part);
});
test('WorldForge UI exposes one-click MP5 creation and GLB export',()=>{
 assert.match(html,/id="createMP5"/);
 assert.match(html,/createMP5GameProp\(B,scene\)/);
 assert.match(html,/id="exportGLB"/);
 assert.match(html,/activeAsset\.asset\.name/);
 assert.match(html,/GLBAsync\(scene,exportName\)/);
});
