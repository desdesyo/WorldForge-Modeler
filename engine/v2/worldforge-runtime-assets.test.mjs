import test from 'node:test';
import assert from 'node:assert/strict';
import { importWorldForgePlacedAssets } from './worldforge-runtime-assets.mjs';

class FakeNode {
 constructor(name,scene=null){this.name=name;this.scene=scene;this.parent=null;this.children=[];this.position={x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z}};this.rotation={y:0};this.scaling={set(x,y,z){this.x=x;this.y=y;this.z=z}};this.metadata={};}
 clone(name,parent=null,doNotCloneChildren=false){const copy=new FakeNode(name,this.scene);if(parent){copy.parent=parent;parent.children.push(copy)}if(!doNotCloneChildren)for(const child of this.children)child.clone(child.name,copy,false);if(this.scene)this.scene.nodes.push(copy);return copy;}
 getChildMeshes(){return this.children.filter(child=>typeof child.getTotalVertices==='function')}
}
class FakeMesh extends FakeNode {getTotalVertices(){return 12}}
class FakeTransformNode extends FakeNode {constructor(name,scene){super(name,scene);scene.nodes.push(this)}}

test('runtime imports a published authored GLB and clones it to every saved map placement',async()=>{
 const scene={nodes:[]};
 const B={TransformNode:FakeTransformNode,SceneLoader:{ImportMeshAsync:async()=>({transformNodes:[],meshes:[new FakeMesh('authored-tree')]})}};
 const manifest={kind:'cartography-plan',qa:{passed:true},placedAssets:[{assetId:'glb-1',name:'Authored tree',placements:[{x:1,y:2,z:3,rotationY:0,scale:1},{x:4,y:5,z:6,rotationY:1,scale:.9,slotId:'tree-2'}]}]};
 const result=await importWorldForgePlacedAssets(B,scene,manifest,async()=>({blob:new Blob(['valid glb payload']),format:'model/gltf-binary'}));
 assert.deepEqual(result,{loaded:1,placements:2,skipped:0});
 assert.equal(scene.nodes.filter(node=>node.metadata?.worldForgeAuthored).length,2);
 assert.ok(scene.nodes.some(node=>node.position.x===4&&node.position.y===5&&node.position.z===6));
});

test('runtime refuses a non-QA manifest and skips unavailable GLB bytes',async()=>{
 const scene={nodes:[]},B={TransformNode:FakeTransformNode,SceneLoader:{ImportMeshAsync:async()=>({meshes:[new FakeMesh('tree')]})}};
 const rejected=await importWorldForgePlacedAssets(B,scene,{kind:'cartography-plan',qa:{passed:false},placedAssets:[]},async()=>null);
 assert.equal(rejected.loaded,0);
 const skipped=await importWorldForgePlacedAssets(B,scene,{kind:'cartography-plan',qa:{passed:true},placedAssets:[{assetId:'missing',placements:[{x:0,y:0,z:0}]}]},async()=>null);
 assert.equal(skipped.skipped,1);
});
