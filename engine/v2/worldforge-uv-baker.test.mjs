import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {buildTriangleAtlasLayout,compareRgbaBuffers,resolveBakeTriangleIndices} from './worldforge-uv-baker.mjs';
test('triangle atlas allocates bounded non-overlapping cells',()=>{const x=buildTriangleAtlasLayout(400,2048);assert.equal(x.resolution,2048);assert.ok(x.columns*x.rows>=400);assert.ok(x.cell>=8);assert.ok(x.margin>0)});
test('atlas rejects invalid counts and unsupported resolution',()=>{assert.throws(()=>buildTriangleAtlasLayout(0));assert.throws(()=>buildTriangleAtlasLayout(3,4096))});
test('UV baker reconstructs safe sequential indices for non-indexed GLB triangle lists',()=>{
 const positions=new Float32Array(9),uvs=new Float32Array(6);
 assert.deepEqual(resolveBakeTriangleIndices({getIndices:()=>null},positions,uvs),[0,1,2]);
 assert.deepEqual(resolveBakeTriangleIndices({getIndices:()=>[0,1,2]},positions,uvs),[0,1,2]);
 assert.equal(resolveBakeTriangleIndices({getIndices:()=>null},new Float32Array(12),new Float32Array(8)),null);
 assert.equal(resolveBakeTriangleIndices({getIndices:()=>null},positions,new Float32Array(4)),null);
});
test('multi-view image metric reports exact match as perfect',()=>{const a=new Uint8ClampedArray([10,20,30,255,200,180,160,255]);const r=compareRgbaBuffers(a,a);assert.equal(r.meanAbsoluteError,0);assert.equal(r.similarity,1);assert.equal(r.psnr,Infinity)});
test('multi-view image metric detects visible changes',()=>{const a=new Uint8ClampedArray([10,20,30,255,10,20,30,255]);const b=new Uint8ClampedArray([240,220,200,255,240,220,200,255]);const r=compareRgbaBuffers(a,b);assert.ok(r.meanAbsoluteError>.5);assert.ok(r.similarity<.2)});

test('bake replacement restores each source mesh original enabled and visibility state',async()=>{
 const {commitBakedReplacement,restoreBakedReplacement}=await import('./worldforge-uv-baker.mjs');
 const make=(enabled,visible,visibility)=>({_isEnabled:enabled,isVisible:visible,visibility,disposed:false,setEnabled(v){this._isEnabled=v},isEnabled(){return this._isEnabled},isDisposed(){return this.disposed},computeWorldMatrix(){}});
 const a=make(true,true,.65),b=make(false,true,.35),c=make(true,false,.8);
 const baked={isDisposed(){return false},setEnabled(v){this.enabled=v},dispose(){this.disposed=true}};
 const resource=()=>({isDisposed(){return false},dispose(){this.disposed=true}});
 const result={sources:[a,b,c],sourceStates:[a,b,c].map(mesh=>({mesh,enabled:mesh._isEnabled,isVisible:mesh.isVisible,visibility:mesh.visibility})),baked,albedoTexture:resource(),ormTexture:resource(),material:resource()};
 commitBakedReplacement(result);
 assert.deepEqual([a.isVisible,b.isVisible,c.isVisible],[false,false,false]);
 const restored=restoreBakedReplacement(result);
 assert.equal(restored.restored,3);
 assert.deepEqual([a._isEnabled,b._isEnabled,c._isEnabled],[true,false,true]);
 assert.deepEqual([a.isVisible,b.isVisible,c.isVisible],[true,true,false]);
 assert.deepEqual([a.visibility,b.visibility,c.visibility],[.65,.35,.8]);
});
test('ORM texture is kept in linear color space and AO is wired as an ambient map',()=>{
 const source=readFileSync(new URL('./worldforge-uv-baker.mjs',import.meta.url),'utf8');
 assert.match(source,/ormTexture\.gammaSpace=false/);
 assert.match(source,/pbr\.ambientTexture=aoTexture/);
 assert.match(source,/pbr\.useAmbientInGrayScale=true/);
});

test('baker generates tangent-space Normal and ray-cast AO maps',()=>{
 const source=readFileSync(new URL('./worldforge-uv-baker.mjs',import.meta.url),'utf8');
 assert.match(source,/buildOcclusionBVH/);
 assert.match(source,/rayTriangle/);
 assert.match(source,/bakeTriangleAO/);
 assert.match(source,/normalImage\.data\[ni\+2\]/);
 assert.match(source,/aoImage\.data\[ni\+1\]/);
 assert.match(source,/pbr\.bumpTexture=normalTexture/);
 assert.match(source,/pbr\.ambientTexture=aoTexture/);
 assert.match(source,/maps:\['baseColor','normal','AO','ORM'\]/);
 assert.doesNotMatch(source,/normalMap:'protected-not-baked'/);
});
test('bake maps are exposed as required MFG stage outputs',()=>{
 const html=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
 assert.match(html,/maps:\['baseColor','normal','AO','ORM'\]/);
 assert.match(html,/normalMap:true,aoMap:true/);
 assert.match(html,/WORLDFORGE_CAPABILITIES\.BAKE_NORMAL/);
 assert.match(html,/WORLDFORGE_CAPABILITIES\.BAKE_AO/);
 assert.match(html,/ЗАПЕЧЬ BASE COLOR \+ NORMAL \+ AO \+ ORM/);
});
