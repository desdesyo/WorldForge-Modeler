import test from "node:test";
import assert from "node:assert/strict";
import {buildBridgeEdgeLoopsGeometry} from "./worldforge-mfg-bridge-loops.mjs";
import {inspectMfgTopology} from "./worldforge-mfg-topology.mjs";
function twoOpenTubes(nA=4,nB=6){
 const positions=[],indices=[];
 const addTube=(n,z0,z1,outerZ,outerIsBottom)=>{
  const base=positions.length/3;
  for(const z of [z0,z1])for(let i=0;i<n;i++){const a=2*Math.PI*i/n;positions.push(Math.cos(a),Math.sin(a),z);}
  for(let i=0;i<n;i++){const a=base+i,b=base+(i+1)%n,c=base+n+(i+1)%n,d=base+n+i;indices.push(a,b,c,a,c,d);}
  const center=positions.length/3;positions.push(0,0,outerZ);
  const ring=outerIsBottom?base:base+n;
  for(let i=0;i<n;i++){const a=ring+i,b=ring+(i+1)%n;if(outerIsBottom)indices.push(center,b,a);else indices.push(center,a,b);}
 };
 addTube(nA,-1,0,-1,true);addTube(nB,1,2,2,false);
 return {positions,indices};
}
test("Bridge Edge Loops resamples unequal boundary loops and closes the manifold",()=>{
 const s=twoOpenTubes(4,6),out=buildBridgeEdgeLoopsGeometry(s.positions,s.indices,{segments:2,twist:1});
 assert.equal(out.sourceBoundaryLoops,2);assert.equal(out.resultBoundaryLoops,0);assert.equal(out.resampledCount,6);assert.equal(out.quads,12);assert.equal(inspectMfgTopology(out).isClosedManifold,true);assert.equal(out.uvPreserved,false);
});
test("Bridge Edge Loops supports explicit loops and validates budgets",()=>{
 const s=twoOpenTubes(4,4);
 assert.throws(()=>buildBridgeEdgeLoopsGeometry(s.positions,s.indices,{segments:0}),/segments/i);
 assert.throws(()=>buildBridgeEdgeLoopsGeometry(s.positions,s.indices,{maxVertices:10}),/maxVertices/i);
 const single=s.indices.slice(0,-6);
 assert.throws(()=>buildBridgeEdgeLoopsGeometry(s.positions,single),/boundary loops|boundary direction|simple boundary/i);
});
