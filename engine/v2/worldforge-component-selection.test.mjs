import test from "node:test";
import assert from "node:assert/strict";
import {normalizeWorldForgeComponentSelection,updateWorldForgeComponentSelection,buildWorldForgeSelectionCommand,buildWorldForgeEdgeCommand,findNearestProjectedComponent} from "./worldforge-component-selection.mjs";
test("component selection normalizes unique indices and rejects invalid data",()=>{
 const s=normalizeWorldForgeComponentSelection({mode:"face",meshName:"Cube",indices:[3,1,3]});
 assert.deepEqual(s.indices,[1,3]);assert.equal(s.schema,"solo.worldforge.component-selection/v1");
 assert.throws(()=>normalizeWorldForgeComponentSelection({mode:"object",meshName:"Cube",indices:[0]}),/mode/);
 assert.throws(()=>normalizeWorldForgeComponentSelection({mode:"vertex",meshName:"Cube",indices:[]}),/non-empty/);
});
test("selection supports additive and toggle updates without crossing mesh or mode",()=>{
 let s=normalizeWorldForgeComponentSelection({mode:"face",meshName:"Cube",indices:[1]});
 s=updateWorldForgeComponentSelection(s,{mode:"face",meshName:"Cube",indices:[2]},{add:true});
 assert.deepEqual(s.indices,[1,2]);
 s=updateWorldForgeComponentSelection(s,{mode:"face",meshName:"Cube",indices:[1]},{toggle:true});
 assert.deepEqual(s.indices,[2]);
 assert.equal(updateWorldForgeComponentSelection(s,{mode:"face",meshName:"Cube",indices:[2]},{toggle:true}),null);
 const other=updateWorldForgeComponentSelection(s,{mode:"vertex",meshName:"Cube",indices:[4]},{add:true});
 assert.equal(other.mode,"vertex");assert.deepEqual(other.indices,[4]);
});
test("face selection builds typed Extrude and Inset commands",()=>{
 const selection={mode:"face",meshName:"Body",indices:[2,4]};
 assert.deepEqual(buildWorldForgeSelectionCommand(selection,{op:"GEOMETRY.EXTRUDE",distance:.2}),{op:"GEOMETRY.EXTRUDE",target:"Body",faceIndices:[2,4],distance:.2});
 assert.deepEqual(buildWorldForgeSelectionCommand(selection,{op:"GEOMETRY.INSET",width:.05,mode:"region"}),{op:"GEOMETRY.INSET",target:"Body",faceIndices:[2,4],width:.05,mode:"region",clampOverlap:true});
 assert.throws(()=>buildWorldForgeSelectionCommand({...selection,mode:"vertex"},{op:"GEOMETRY.INSET",width:.1}),/Only face/);
 assert.throws(()=>buildWorldForgeSelectionCommand(selection,{op:"GEOMETRY.INSET",width:0}),/positive/);
});
test("edge selection builds typed Bevel and Edge Slide commands",()=>{
 const selection={mode:"edge",meshName:"Body",indices:[2,5]};
 assert.deepEqual(buildWorldForgeEdgeCommand(selection,{op:"GEOMETRY.BEVEL",selectedEdges:[[3,1],[2,4],[1,3]],width:.02,segments:3}),{op:"GEOMETRY.BEVEL",target:"Body",selectedEdges:[[1,3],[2,4]],width:.02,segments:3,profile:.5,clampOverlap:true,angleThresholdDeg:0});
 assert.deepEqual(buildWorldForgeEdgeCommand(selection,{op:"GEOMETRY.LOOP_CUT",selectedEdges:[[5,2]],slide:.1}),{op:"GEOMETRY.LOOP_CUT",target:"Body",seedEdge:[2,5],slide:.1});
 assert.throws(()=>buildWorldForgeEdgeCommand({...selection,mode:"face"},{op:"GEOMETRY.BEVEL",selectedEdges:[[0,1]],width:.02}),/Only edge/);
 assert.throws(()=>buildWorldForgeEdgeCommand(selection,{op:"GEOMETRY.LOOP_CUT",selectedEdges:[[0,1],[1,2]],slide:0}),/exactly one/);
 assert.throws(()=>buildWorldForgeEdgeCommand(selection,{op:"GEOMETRY.LOOP_CUT",selectedEdges:[[0,1]],slide:.5}),/between/);
 assert.throws(()=>buildWorldForgeEdgeCommand(selection,{op:"GEOMETRY.BEVEL",selectedEdges:[[0,1]],width:0}),/positive/);
});
test("projected vertex and edge picking use a bounded screen-space tolerance",()=>{
 const projectedVertices=[{x:0,y:0},{x:100,y:0},{x:100,y:100}];
 assert.deepEqual(findNearestProjectedComponent({mode:"vertex",projectedVertices,triangleIndices:[0,1,2],x:4,y:3}),{indices:[0],distance:5});
 assert.deepEqual(findNearestProjectedComponent({mode:"edge",projectedVertices,triangleIndices:[0,1,2],x:50,y:4}),{indices:[0,1],edgeSlot:0,distance:4});
 assert.equal(findNearestProjectedComponent({mode:"vertex",projectedVertices,triangleIndices:[0,1,2],x:50,y:50}),null);
});
