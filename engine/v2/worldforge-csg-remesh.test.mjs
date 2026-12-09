import test from "node:test";
import assert from "node:assert/strict";
import {buildBooleanGeometry,buildUniformRemeshGeometry} from "./worldforge-csg-remesh.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";

function box(x0=0,x1=1,y0=0,y1=1,z0=0,z1=1){
 const p=[x0,y0,z0,x1,y0,z0,x1,y1,z0,x0,y1,z0,x0,y0,z1,x1,y0,z1,x1,y1,z1,x0,y1,z1];
 const ix=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 return {positions:p,indices:ix};
}
function signedVolume(g){let v=0;for(let i=0;i<g.indices.length;i+=3){const a=g.indices[i]*3,b=g.indices[i+1]*3,c=g.indices[i+2]*3;const ax=g.positions[a],ay=g.positions[a+1],az=g.positions[a+2],bx=g.positions[b],by=g.positions[b+1],bz=g.positions[b+2],cx=g.positions[c],cy=g.positions[c+1],cz=g.positions[c+2];v+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6;}return Math.abs(v);}
test("BSP Boolean union, subtraction and intersection produce expected closed solids",()=>{
 const a=box(),b=box(.5,1.5);
 for(const [operation,expected] of [["union",1.5],["subtract",.5],["intersect",.5]]){
  const out=buildBooleanGeometry(a,b,{operation});
  assert.ok(Math.abs(signedVolume(out)-expected)<1e-5,operation+" volume actual="+signedVolume(out)+" vertices="+out.vertexCount+" triangles="+out.triangleCount+" topology="+JSON.stringify(inspectMfgTopology(out)));
  assert.equal(inspectMfgTopology(out).isClosedManifold,true,operation+" closed manifold");
  assert.ok(out.triangleCount>0);
 }
});
test("Boolean rejects unknown operations, invalid indices and empty results",()=>{
 assert.throws(()=>buildBooleanGeometry(box(),box(),{operation:"xor"}),/union\|subtract\|intersect/);
 assert.throws(()=>buildBooleanGeometry({positions:[0,0,0],indices:[0,1,2]},box()),/Indexed triangle/);
 assert.throws(()=>buildBooleanGeometry(box(),box(2,3),{operation:"intersect"}),/empty mesh/);
});
test("uniform remesh refines long edges, preserves UVs and keeps shared topology",()=>{
 const source=box(),uvs=Array.from({length:source.positions.length/3},(_,i)=>[i%2,Math.floor(i/2)%2]).flat();
 const out=buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.6,iterations:3,uvs});
 assert.ok(out.triangleCount>source.indices.length/3);
 assert.equal(out.uvs.length,out.vertexCount*2);
 assert.equal(inspectMfgTopology(out).isClosedManifold,true);
});
test("uniform remesh validates quality and triangle budgets",()=>{
 const source=box();
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:0}),/positive/);
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.1,iterations:7}),/1..6/);
 assert.throws(()=>buildUniformRemeshGeometry(source.positions,source.indices,{targetEdgeLength:.1,iterations:6,maxTriangles:20}),/triangle budget/);
});
