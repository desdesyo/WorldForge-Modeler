import test from "node:test";
import assert from "node:assert/strict";
import {parseWorldForgeOBJ,createWorldForgeDirectMeshPlan} from "./worldforge-direct-mesh-authoring.mjs";
const tetra=`o Tetrahedron
v 0 0 0
v 1 0 0
v 0 1 0
v 0 0 1
f 1 3 2
f 1 2 4
f 2 3 4
f 3 1 4`;
test("imports authored OBJ topology without constructing procedural primitives",()=>{
 const mesh=parseWorldForgeOBJ(tetra,{objectName:"Tetrahedron"});
 assert.equal(mesh.topology.vertices,4);assert.equal(mesh.topology.triangles,4);assert.equal(mesh.closed,true);
 const plan=createWorldForgeDirectMeshPlan({mesh});
 assert.equal(plan.engine,"direct-authored-mesh");assert.equal(plan.commands.length,1);
 assert.equal(plan.commands[0].positions.length,12);assert.equal(plan.commands[0].indices.length,12);
});
test("triangulates polygon faces and resolves negative OBJ indices",()=>{
 const mesh=parseWorldForgeOBJ("v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf -4 -3 -2 -1");
 assert.equal(mesh.topology.triangles,2);assert.equal(mesh.topology.faces,1);
});
test("reports open boundaries and preserves OBJ groups",()=>{
 const mesh=parseWorldForgeOBJ("o shell\ng front\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3");
 assert.equal(mesh.closed,false);assert.equal(mesh.topology.boundaryEdges,3);assert.deepEqual(mesh.sourceGroups,["front"]);
});
test("rejects malformed, out-of-range and degenerate geometry",()=>{
 assert.throws(()=>parseWorldForgeOBJ("v 0 0 0\nv 1 0 0\nf 1 2"),/outside|at least three|vertices/i);
 assert.throws(()=>parseWorldForgeOBJ("v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3"),/non-degenerate/i);
 assert.throws(()=>parseWorldForgeOBJ("v NaN 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3"),/non-finite/i);
});
test("direct mesh planner refuses missing or invalid authored geometry",()=>{
 assert.throws(()=>createWorldForgeDirectMeshPlan({}),/directly authored mesh/i);
 const mesh=parseWorldForgeOBJ(tetra);const plan=createWorldForgeDirectMeshPlan({mesh});
 assert.equal(plan.commands[0].op,"GEOMETRY.CREATE_MESH");
});
