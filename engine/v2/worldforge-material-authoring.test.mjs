import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLDFORGE_MATERIAL_PRESETS,createProceduralMaterial,createProceduralNormalTexture,createProceduralOrmTexture,createMaterialLayerStack,ensureMeshUVs,applyMaterialToMeshes,getPickUV,paintTextureAtUV,paintPbrChannelAtUV,paintMaterialMaskAtUV,captureTexturePixels,restoreTexturePixels,saveWorldForgeMaterial,listWorldForgeMaterials,getWorldForgeMaterial,deleteWorldForgeMaterial} from './worldforge-material-authoring.mjs';

class FakeGradient{constructor(){this.stops=[];}addColorStop(at,color){this.stops.push([at,color]);}}
class FakeContext{
 constructor(width,height){this.canvas={width,height,toDataURL:()=> 'data:image/png;base64,TEST'};this.calls=[];this.data=new Uint8ClampedArray(width*height*4);}
 createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)};}createLinearGradient(){return new FakeGradient();}createRadialGradient(){return new FakeGradient();}
 fillRect(...a){this.calls.push(['fillRect',...a]);}clearRect(...a){this.calls.push(['clearRect',...a]);}drawImage(...a){this.calls.push(['drawImage',...a]);}beginPath(){this.calls.push(['beginPath']);}closePath(){}moveTo(){}lineTo(){}bezierCurveTo(){}quadraticCurveTo(){}ellipse(){}arc(){}fill(){}stroke(){}rect(){}save(){}restore(){}
 getImageData(x,y,width,height){return {x,y,width,height,data:this.data.slice()};}putImageData(image){this.data=image.data.slice();this.calls.push(['putImageData']);}
}
class FakeDynamicTexture{
 constructor(name,size){this.name=name;this.width=size.width;this.height=size.height;this.ctx=new FakeContext(this.width,this.height);this.updates=0;}
 getContext(){return this.ctx;}getSize(){return {width:this.width,height:this.height};}update(){this.updates++;}
}
class FakePBRMaterial{constructor(name){this.name=name;}}
class FakeRequest{constructor(run){queueMicrotask(()=>{try{this.result=run();this.onsuccess?.();}catch(error){this.error=error;this.onerror?.();}});}}
class FakeDatabase{
 constructor(){this.stores=new Map();this.objectStoreNames={contains:name=>this.stores.has(name)};}
 createObjectStore(name){this.stores.set(name,new Map());return {};}
 transaction(name){const db=this;return {error:null,objectStore(){const map=db.stores.get(name);return {put:value=>new FakeRequest(()=>{map.set(value.id,JSON.parse(JSON.stringify(value)));return value.id;}),get:id=>new FakeRequest(()=>map.get(id)||null),getAll:()=>new FakeRequest(()=>[...map.values()].map(x=>JSON.parse(JSON.stringify(x)))),delete:id=>new FakeRequest(()=>map.delete(id))};}};}
 close(){}
}
class FakeIndexedDB{constructor(){this.db=null;}open(){const request={};queueMicrotask(()=>{if(!this.db){this.db=new FakeDatabase();request.result=this.db;request.onupgradeneeded?.();}else request.result=this.db;request.onsuccess?.();});return request;}}
class FakeColor3{constructor(r,g,b){Object.assign(this,{r,g,b});}}
const B={DynamicTexture:FakeDynamicTexture,PBRMaterial:FakePBRMaterial,Color3:FakeColor3,Texture:{TRILINEAR_SAMPLINGMODE:3,WRAP_ADDRESSMODE:1},VertexBuffer:{PositionKind:'position',UVKind:'uv'}};

function meshFixture(positions){const data={position:positions.slice()};return {isDisposed:()=>false,getTotalVertices:()=>data.position.length/3,isVerticesDataPresent:k=>!!data[k],getVerticesData:k=>data[k],setVerticesData(k,v){data[k]=v.slice();},set material(v){this._material=v;},get material(){return this._material;},metadata:{},get uv(){return data.uv;}};}

test('material catalog includes natural, worn, architectural and artistic surfaces',()=>{
 for(const key of ['forest','grass','gravel','wornTrail','stone','concrete','asphalt','wetCobblestone','velvet','obsidian','custom'])assert.ok(WORLDFORGE_MATERIAL_PRESETS[key]);
});

test('procedural materials create editable PBR albedo textures with deterministic metadata',()=>{
 const a=createProceduralMaterial(B,{}, {preset:'gravel',width:128,height:128,seed:7});
 const b=createProceduralMaterial(B,{}, {preset:'gravel',width:128,height:128,seed:7});
 assert.equal(a.material.albedoTexture,a.texture);assert.ok(a.material.bumpTexture,'PBR material must include a generated normal map');assert.equal(a.material.bumpTexture,a.normalTexture);assert.equal(a.material.roughness,.92);assert.equal(a.material.metallic,0);
 assert.equal(a.metadata.seed,7);assert.equal(a.metadata.preset,'gravel');assert.equal(a.metadata.normalStrength,1.25);assert.equal(a.texture.updates,1);
 assert.ok(a.texture.ctx.calls.some(x=>x[0]==='fillRect'));assert.ok(b.texture.ctx.calls.length>0);
});

test('UV fallback creates a bounded planar projection without replacing valid UVs',()=>{
 const mesh=meshFixture([-2,0,-1,2,0,-1,2,0,3,-2,0,3]);
 const generated=ensureMeshUVs(B,mesh);assert.equal(generated.generated,true);assert.equal(mesh.uv.length,8);
 assert.ok(mesh.uv.every(v=>v>=0&&v<=1));
 assert.equal(ensureMeshUVs(B,mesh).generated,false);
});

test('material application assigns one shared material and ensures UVs on every target',()=>{
 const meshes=[meshFixture([0,0,0,1,0,0,0,0,1]),meshFixture([0,0,0,0,1,0,1,0,0])];
 const mat={name:'test',metadata:{worldForgeMaterial:{preset:'stone'}}};
 const result=applyMaterialToMeshes(B,meshes,mat);assert.equal(result.applied,2);assert.equal(result.generatedUVs,2);
 assert.ok(meshes.every(m=>m.material===mat));
});

test('pick UV is read safely and invalid/missing UVs are rejected',()=>{
 assert.deepEqual(getPickUV({getTextureCoordinates:()=>({x:.25,y:.75})}),{x:.25,y:.75});
 assert.equal(getPickUV({getTextureCoordinates:()=>null}),null);
});

test('paint brush maps UVs to texture pixels, wraps at edges and updates the texture',()=>{
 const texture=new FakeDynamicTexture('paint',{width:128,height:128});
 const result=paintTextureAtUV(texture,{x:.02,y:.98},{color:'#ff8800',radius:12,opacity:.7});
 assert.ok(result.x<3&&result.y<3);assert.equal(texture.updates,1);
 const arcs=texture.ctx.calls.filter(x=>x[0]==='beginPath');assert.ok(arcs.length>=4,'edge brush should paint wrapped copies across both texture borders');
});

test('material layer stack recovers when Babylon composite texture has no 2D context',()=>{
 const previousDocument=globalThis.document;
 class NullCompositeTexture extends FakeDynamicTexture{
  constructor(name,size){super(name,size);if(name==='WorldForge · Composite'&&typeof size.getContext!=='function')this.ctx=null;}
 }
 globalThis.document={createElement(tag){assert.equal(tag,'canvas');return {width:0,height:0,getContext(){return new FakeContext(this.width,this.height);}};}};
 try{
  const fallbackB={...B,DynamicTexture:NullCompositeTexture};
  const stack=createMaterialLayerStack(fallbackB,{},new FakeDynamicTexture('base',{width:32,height:32}));
  assert.ok(stack.getCompositeTexture().getContext(),'fallback canvas must provide a 2D drawing context');
  assert.ok(stack.compose().getContext());
 }finally{
  if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
 }
});
test('material composite keeps its first valid 2D context if the texture stops exposing it',()=>{
 class OneShotCompositeTexture extends FakeDynamicTexture{
  constructor(name,size){super(name,size);this.contextReads=0;}
  getContext(){this.contextReads++;return this.name==='WorldForge · Composite'&&this.contextReads>1?null:this.ctx;}
 }
 const flakyB={...B,DynamicTexture:OneShotCompositeTexture};
 const stack=createMaterialLayerStack(flakyB,{},new FakeDynamicTexture('base',{width:32,height:32}));
 const composite=stack.getCompositeTexture();assert.equal(stack.compose(),composite);
 assert.ok(composite.ctx.calls.some(call=>call[0]==='clearRect'));
 assert.ok(stack.getLayers().length>=2);
});
test('material layer stack supports non-destructive paint layers, opacity, visibility and serialization',()=>{
 const base=new FakeDynamicTexture('base',{width:128,height:128}),stack=createMaterialLayerStack(B,{},base);
 assert.equal(stack.getLayers().length,2);const first=stack.getActiveLayer();assert.equal(first.name,'Рисование 1');
 paintTextureAtUV(first.texture,{x:.5,y:.5},{color:'#d0a56a',radius:8});
 const detail=stack.addLayer('Dirt details');assert.equal(stack.getLayers().length,3);assert.equal(stack.getActiveLayer().id,detail.id);
 assert.equal(stack.setOpacity(detail.id,.35),true);assert.equal(stack.getLayer(detail.id).opacity,.35);
 assert.equal(stack.toggleVisibility(detail.id),true);assert.equal(stack.getLayer(detail.id).visible,false);
 const composite=stack.compose();assert.ok(composite.ctx.calls.some(x=>x[0]==='drawImage'));
 const serialized=stack.serialize();assert.equal(serialized.length,3);assert.ok(serialized.every(x=>x.textureDataUrl.startsWith('data:image/')));assert.ok(serialized.filter(x=>!x.locked).every(x=>x.maskTextureDataUrl?.startsWith('data:image/')),'editable paint layers must serialize their masks; the locked base layer has no mask');assert.ok(stack.getActiveMaskTexture());
 const maskPaint=paintMaterialMaskAtUV(stack,{x:.5,y:.5},{hide:true,radius:8});assert.ok(maskPaint.radius>0);assert.equal(detail.maskEnabled,true);
 const reloaded=createMaterialLayerStack(B,{},new FakeDynamicTexture('reloaded',{width:128,height:128}),{createDefaultLayer:false});reloaded.addLayer('Restored',{id:'paint-1'});const fresh=reloaded.addLayer('New after reload');assert.notEqual(fresh.id,'paint-1','new layer IDs must not collide with IDs restored from the shared library');
});

test('texture snapshots restore pixel data and export as PNG',()=>{
 const texture=new FakeDynamicTexture('paint',{width:128,height:128});texture.ctx.data[0]=17;
 const snapshot=captureTexturePixels(texture);texture.ctx.data[0]=99;restoreTexturePixels(texture,snapshot);
 assert.equal(texture.ctx.data[0],17);assert.equal(texture.updates,1);
});


test('shared IndexedDB material library saves, lists, loads and deletes materials across tools',async()=>{
 const indexedDBImpl=new FakeIndexedDB();
 const record=await saveWorldForgeMaterial({id:'shared-test',name:'Wet gravel',metadata:{preset:'gravel',roughness:.9,metallic:0,width:128,height:128},textureDataUrl:'data:image/png;base64,TEST',ormTextureDataUrl:'data:image/png;base64,ORM',layers:[{id:'base',name:'Основа',locked:true,textureDataUrl:'data:image/png;base64,BASE'},{id:'paint-1',name:'Рисование 1',opacity:.8,visible:true,textureDataUrl:'data:image/png;base64,LAYER',maskTextureDataUrl:'data:image/png;base64,MASK',maskEnabled:true}]},{indexedDBImpl});
 assert.equal(record.id,'shared-test');
 const list=await listWorldForgeMaterials({indexedDBImpl});assert.equal(list.length,1);assert.equal(list[0].name,'Wet gravel');assert.equal('textureDataUrl' in list[0],false);assert.equal('layers' in list[0],false);assert.equal('ormTextureDataUrl' in list[0],false);
 const loaded=await getWorldForgeMaterial('shared-test',{indexedDBImpl});assert.equal(loaded.textureDataUrl,'data:image/png;base64,TEST');assert.equal(loaded.ormTextureDataUrl,'data:image/png;base64,ORM');assert.equal(loaded.layers.length,2);assert.equal(loaded.layers[1].maskTextureDataUrl,'data:image/png;base64,MASK');
 assert.equal(await deleteWorldForgeMaterial('shared-test',{indexedDBImpl}),true);
 assert.equal((await listWorldForgeMaterials({indexedDBImpl})).length,0);
});

test('shared material library rejects records without a valid image data URL',async()=>{
 await assert.rejects(()=>saveWorldForgeMaterial({name:'broken',metadata:{},textureDataUrl:'not-an-image'},{indexedDBImpl:new FakeIndexedDB()}),/image data URL/);
});


test('procedural normal maps wrap and update their PBR texture',()=>{
 const albedo=new FakeDynamicTexture('albedo',{width:128,height:128});const normal=createProceduralNormalTexture(B,{},albedo,{strength:.9});
 assert.equal(normal.width,128);assert.equal(normal.height,128);assert.equal(normal.wrapU,1);assert.equal(normal.wrapV,1);assert.equal(normal.updates,1);
});

test('procedural ORM texture packs ambient occlusion, roughness and metallic into RGB channels',()=>{
 const orm=createProceduralOrmTexture(B,{}, {width:128,height:128,ambientOcclusion:.5,roughness:.75,metallic:.25});
 assert.equal(orm.width,128);assert.equal(orm.height,128);assert.equal(orm.updates,1);
 assert.deepEqual(Array.from(orm.ctx.data.slice(0,4)),[128,191,64,255]);
});

test('PBR channel brush edits only the selected packed ORM channel',()=>{
 const texture=new FakeDynamicTexture('orm',{width:128,height:128});
 texture.ctx.data.set([10,20,30,255],(64*128+64)*4);
 const result=paintPbrChannelAtUV(texture,{x:.5,y:.5},{channel:'roughness',value:1,radius:8,opacity:1,softness:.7});
 const pixel=Array.from(texture.ctx.data.slice((64*128+64)*4,(64*128+64)*4+4));
 assert.equal(result.channel,'roughness');assert.deepEqual(pixel,[10,255,30,255]);
 assert.throws(()=>paintPbrChannelAtUV(texture,{x:.5,y:.5},{channel:'emissive'}),/Invalid PBR channel/);
});
