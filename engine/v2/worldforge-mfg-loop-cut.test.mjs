import test from "node:test";
import assert from "node:assert/strict";
import {buildLoopCutGeometry,traceClosedEdgeLoop} from "./worldforge-mfg-loop-cut.mjs";
import {WORLDFORGE_COMMAND_CAPABILITIES,WORLDFORGE_COMMAND_TEMPLATES,validateWorldForgeCommand} from "./worldforge-command-database.mjs";

const tetra={
 positions:[0,0,1, -1,0,0, 1,0,0, 0,1,0],
 // Consistent closed tetrahedron winding.
 indices:[0,2,1, 0,1,3, 0,3,2, 1,2,3]
};
const equator=[[0,1],[1,3],[3,2],[2,0]];

function edgeCounts(indices){const uses=new Map();for(let i=0;i<indices.length;i+=3)for(const [a,b] of [[indices[i],indices[i+1]],[indices[i+1],indices[i+2]],[indices[i+2],indices[i]]]){const k=a<b?a+":"+b:b+":"+a;uses.set(k,(uses.get(k)||0)+1);}return [...uses.values()];}

test("Loop Cut is a first-class typed geometry command",()=>{
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["GEOMETRY.LOOP_CUT"].status,"implemented");
 assert.equal(WORLDFORGE_COMMAND_CAPABILITIES["GEOMETRY.LOOP_CUT"].mutates,true);
 assert.ok(WORLDFORGE_COMMAND_TEMPLATES.some(x=>x.command==="GEOMETRY.LOOP_CUT"));
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",loopEdges:equator,slide:0}).ok,true);
 assert.equal(validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",seedEdge:[0,1],slide:0}).ok,true);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",seedEdge:[0,1],loopEdges:equator}),/exactly one/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",loopEdges:[[0,1],[1,2]]}),/exactly one|at least three/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",loopEdges:equator,slide:.5}),/between -0.49 and 0.49/);
 assert.throws(()=>validateWorldForgeCommand({op:"GEOMETRY.LOOP_CUT",target:"fixture",loopEdges:equator,unknown:true}),/does not accept field/);
});

test("Loop Cut inserts one continuous closed ring and preserves a closed manifold",()=>{
 const before=structuredClone(tetra);
 const result=buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:equator});
 assert.equal(result.cutEdgeCount,4);
 assert.equal(result.splitTriangles,4);
 assert.equal(result.vertexCount,8);
 assert.equal(result.triangleCount,12);
 assert.ok(edgeCounts(result.indices).every(n=>n===2));
 assert.deepEqual(tetra,before,"source buffers are not mutated");
 assert.equal(result.uvPreserved,false);
});

test("Edge Slide moves cut points along source edges and is deterministic",()=>{
 const center=buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:equator,slide:0});
 const slid=buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:equator,slide:.2});
 assert.equal(center.edgePosition,.5);
 assert.equal(slid.edgePosition,.7);
 assert.notDeepEqual(center.positions,slid.positions);
 assert.deepEqual(slid,buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:equator,slide:.2}));
 assert.ok(edgeCounts(slid.indices).every(n=>n===2));
});

test("Loop Cut fails atomically on open, disconnected, invalid or non-quad-crossing paths",()=>{
 const source=structuredClone(tetra);
 assert.throws(()=>buildLoopCutGeometry(tetra.positions,tetra.indices.slice(0,-3),{loopEdges:equator}),/closed two-manifold/);
 assert.throws(()=>buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:[[0,1],[1,3],[0,2]]}),/degree/);
 assert.throws(()=>buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:[[0,1],[3,1],[3,2],[2,0]]}),/ordered head-to-tail/);
 assert.throws(()=>buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:[[0,1],[1,3],[3,2],[2,0],[0,3]]}),/repeat|degree/);
 assert.throws(()=>buildLoopCutGeometry(tetra.positions,tetra.indices,{loopEdges:equator,maxTriangles:5}),/output exceeds/);
 assert.deepEqual(tetra,source);
});

test("Automatic Loop Cut traversal discovers a valid ordered cycle from one seed edge",()=>{
 const loop=traceClosedEdgeLoop(tetra.positions,tetra.indices,[0,1]);
 assert.equal(loop.length,4);\n assert.deepEqual(loop[0],[0,1]);\n assert.equal(loop.at(-1)[1],0);\n assert.ok(loop.every((pair,i)=>pair[1]===loop[(i+1)%loop.length][0]));
 const result=buildLoopCutGeometry(tetra.positions,tetra.indices,{seedEdge:[0,1]});
 assert.equal(result.automaticLoop,true);
 assert.deepEqual(result.loopEdges,loop);
 assert.equal(result.triangleCount,12);
 assert.ok(edgeCounts(result.indices).every(n=>n===2));
});
test("Automatic Loop Cut traversal rejects missing seeds and obeys search budgets",()=>{
 assert.throws(()=>traceClosedEdgeLoop(tetra.positions,tetra.indices,[0,99]),/does not exist/);
 assert.throws(()=>traceClosedEdgeLoop(tetra.positions,tetra.indices,[0,1],{maxSearchStates:1}),/exceeded maxSearchStates/);
});
