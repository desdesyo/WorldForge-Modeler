import test from "node:test";
import assert from "node:assert/strict";
import {orientClosedWorldForgeTriangles,enforceWorldForgeOpaqueMaterial} from "./worldforge-surface-guard.mjs";

const positions=[0,0,0,1,0,0,0,1,0,0,0,1];
const outwardForBabylon=[0,1,2,0,3,1,1,3,2,2,3,0];
const inward=[0,2,1,0,1,3,1,2,3,2,0,3];
function volume(indices){let v=0;for(let i=0;i<indices.length;i+=3){const [a,b,c]=[0,1,2].map(k=>indices[i+k]*3),p=positions;
 v+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);}return v/6;}

test("inside-out closed mesh is turned outward",()=>{
 assert.ok(volume(orientClosedWorldForgeTriangles(positions,inward))<0);
});
test("correct closed mesh is left unchanged",()=>{
 assert.deepEqual(orientClosedWorldForgeTriangles(positions,outwardForBabylon),outwardForBabylon);
});
test("a single wrong face is repaired",()=>{
 const broken=outwardForBabylon.slice();[broken[1],broken[2]]=[broken[2],broken[1]];
 assert.deepEqual(orientClosedWorldForgeTriangles(positions,broken),outwardForBabylon);
});
test("open mesh is not changed",()=>{
 assert.deepEqual(orientClosedWorldForgeTriangles(positions,[0,1,2]),[0,1,2]);
});
test("material is forced opaque",()=>{
 const material={alpha:.3,transparencyMode:2,backFaceCulling:false,opacityTexture:{}};
 enforceWorldForgeOpaqueMaterial(material);
 assert.equal(material.alpha,1);assert.equal(material.transparencyMode,0);
 assert.equal(material.backFaceCulling,true);assert.equal(material.opacityTexture,null);
});

test("non-manifold mesh is preserved without automatic flipping",()=>{
 const nonManifold=[...outwardForBabylon,0,1,2];
 assert.deepEqual(orientClosedWorldForgeTriangles(positions,nonManifold),nonManifold);
});
test("disconnected closed shells are oriented independently",()=>{
 const secondOffset=4;
 const twoPositions=[...positions,...positions.map((value,index)=>value+(index%3===0?3:0))];
 const twoShells=[...inward,...outwardForBabylon.map(index=>index+secondOffset)];
 const result=orientClosedWorldForgeTriangles(twoPositions,twoShells);
 assert.ok(volumeFor(twoPositions,result.slice(0,12))<0);
 const second= result.slice(12).map(index=>index-secondOffset);
 assert.ok(volumeFor(twoPositions,second)<0);
});
test("zero-volume closed shell is rejected as ambiguous",()=>{
 const flat=[0,0,0,1,0,0,0,1,0,1,1,0];
 assert.throws(()=>orientClosedWorldForgeTriangles(flat,outwardForBabylon),/near-zero signed volume/);
});
test("opaque material guard resets every transparency/depth flag",()=>{
 const material={alpha:.2,transparencyMode:2,backFaceCulling:false,forceDepthWrite:false,disableDepthWrite:true,needDepthPrePass:true,twoSidedLighting:true,separateCullingPass:true,useAlphaFromAlbedoTexture:true,useAlphaFromDiffuseTexture:true,opacityTexture:{}};
 enforceWorldForgeOpaqueMaterial(material);
 assert.equal(material.alpha,1);
 assert.equal(material.transparencyMode,0);
 assert.equal(material.backFaceCulling,true);
 assert.equal(material.forceDepthWrite,true);
 assert.equal(material.disableDepthWrite,false);
 assert.equal(material.needDepthPrePass,false);
 assert.equal(material.twoSidedLighting,false);
 assert.equal(material.separateCullingPass,false);
 assert.equal(material.useAlphaFromAlbedoTexture,false);
 assert.equal(material.useAlphaFromDiffuseTexture,false);
 assert.equal(material.opacityTexture,null);
});
