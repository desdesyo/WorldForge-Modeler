import test from "node:test";
import assert from "node:assert/strict";
import {getWorldForgeCommandTemplate,validateWorldForgeCommand} from "../engine/v2/worldforge-command-database.mjs";

test("component transform is registered as a mutating geometry operation",()=>{
 const cap=validateWorldForgeCommand({op:"GEOMETRY.COMPONENT_TRANSFORM",target:"mesh_A",vertexIndices:[0,2],mode:"translate",vector:{x:1,y:0,z:-2}});
 assert.equal(cap.op,"GEOMETRY.COMPONENT_TRANSFORM");
 const template=getWorldForgeCommandTemplate("geometry.component-transform");
 assert.equal(template.template.op,"GEOMETRY.COMPONENT_TRANSFORM");
});

test("component transform accepts translate, scale and rotate vectors",()=>{
 for(const mode of ["translate","scale","rotate"]){
  const vector=mode==="scale"?{x:1,y:1,z:1}:{x:0,y:0,z:0};
  assert.doesNotThrow(()=>validateWorldForgeCommand({op:"GEOMETRY.COMPONENT_TRANSFORM",target:"mesh_A",vertexIndices:[0],mode,vector}));
 }
});

test("component transform rejects invalid selection and unsafe vectors",()=>{
 const base={op:"GEOMETRY.COMPONENT_TRANSFORM",target:"mesh_A",vertexIndices:[0],mode:"translate",vector:{x:0,y:0,z:0}};
 assert.throws(()=>validateWorldForgeCommand({...base,vertexIndices:[]}),/vertexIndices/);
 assert.throws(()=>validateWorldForgeCommand({...base,vertexIndices:[0,0]}),/duplicates/);
 assert.throws(()=>validateWorldForgeCommand({...base,mode:"bevel"}),/mode/);
 assert.throws(()=>validateWorldForgeCommand({...base,vector:{x:Infinity,y:0,z:0}}),/finite/);
 assert.throws(()=>validateWorldForgeCommand({...base,mode:"scale",vector:{x:0,y:1,z:1}}),/cannot be zero/);
});
