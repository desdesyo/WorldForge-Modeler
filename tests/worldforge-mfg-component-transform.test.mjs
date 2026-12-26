import test from "node:test";
import assert from "node:assert/strict";
import {buildComponentTransformGeometry} from "../engine/v2/worldforge-mfg-component-transform.mjs";
const positions=[0,0,0,1,0,0,0,1,0,0,0,1],indices=[0,1,2,0,3,1];
test("translates only explicitly selected vertices and preserves topology",()=>{
 const before=positions.slice(),ix=indices.slice();
 const out=buildComponentTransformGeometry(positions,indices,{vertexIndices:[1,3],vector:{x:2,y:-1,z:.5}});
 assert.deepEqual(out.positions.slice(3,6),[3,-1,.5]);
 assert.deepEqual(out.positions.slice(9,12),[2,-1,1.5]);
 assert.deepEqual(out.positions.slice(0,3),[0,0,0]);
 assert.deepEqual(out.indices,indices);assert.deepEqual(positions,before);assert.deepEqual(indices,ix);
 assert.equal(out.topologyPreserved,true);assert.equal(out.sourceBuffersMutated,false);
});
test("scales selected vertices around their centroid",()=>{
 const out=buildComponentTransformGeometry(positions,indices,{vertexIndices:[0,1],mode:"scale",vector:{x:2,y:1,z:1}});
 assert.deepEqual(out.positions.slice(0,3),[-.5,0,0]);
 assert.deepEqual(out.positions.slice(3,6),[1.5,0,0]);
});
test("rotates selected vertices in XYZ order around explicit pivot",()=>{
 const out=buildComponentTransformGeometry(positions,indices,{vertexIndices:[1],mode:"rotate",vector:{x:0,y:0,z:90},pivot:{x:0,y:0,z:0}});
 assert.ok(Math.abs(out.positions[3])<1e-10);assert.ok(Math.abs(out.positions[4]-1)<1e-10);
});
test("preserves UV0 and vertex colors without mutating source buffers",()=>{
 const uvs=[0,0,1,0,0,1,.5,.5],colors=[1,0,0,1,0,1,0,1,0,0,1,1,1,1,1,1];
 const beforeUvs=uvs.slice(),beforeColors=colors.slice();
 const out=buildComponentTransformGeometry(positions,indices,{vertexIndices:[0],vector:{x:.2,y:0,z:0},uvs,colors});
 assert.deepEqual(out.uvs,uvs);assert.deepEqual(out.colors,colors);
 assert.equal(out.uvPreserved,true);assert.equal(out.colorsPreserved,true);
 assert.deepEqual(uvs,beforeUvs);assert.deepEqual(colors,beforeColors);
});
test("rejects malformed UV and vertex color buffers",()=>{
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[0],uvs:[0,0]}),/two finite values per vertex/);
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[0],colors:[1,0,0]}),/three or four finite values per vertex/);
});
test("rejects empty, duplicate and out-of-range selections",()=>{
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[]}),/non-empty/);
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[1,1]}),/duplicates/);
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[99]}),/out of range/);
});
test("rejects non-finite transforms and invalid modes",()=>{
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[0],vector:{x:NaN,y:0,z:0}}),/finite/);
 assert.throws(()=>buildComponentTransformGeometry(positions,indices,{vertexIndices:[0],mode:"bevel"}),/mode/);
});
