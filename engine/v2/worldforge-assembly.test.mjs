import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compileWorldForgeAssembly} from "./worldforge-assembly.mjs";
import {validateWorldForgeCommand} from "./worldforge-command-database.mjs";

const objects=JSON.parse(readFileSync(new URL("../../tests/fixtures/assembly-objects.json",import.meta.url),"utf8"));
const box=(name,y)=>({name,shape:"box",size:[0.1,0.1,0.1],position:[0,y,0]});

test("unrelated objects compile into closed meshes accepted by CREATE_MESH",()=>{
 for(const object of objects){
  const plan=compileWorldForgeAssembly(object);
  assert.equal(plan.commands.length,object.parts.length,object.name);
  for(const command of plan.commands)assert.equal(validateWorldForgeCommand(command).op,"GEOMETRY.CREATE_MESH");
  assert.equal(validateWorldForgeCommand({op:"ASSEMBLY.CREATE",...object}).op,"ASSEMBLY.CREATE");
 }
});
test("a part hanging in the air is refused",()=>{
 assert.throws(()=>compileWorldForgeAssembly({name:"x",parts:[box("a",0),box("b",0.5)]}),/do not touch.*b/);
});
test("open lathe profiles, duplicate names and unknown shapes are refused",()=>{
 assert.throws(()=>compileWorldForgeAssembly({name:"x",parts:[{name:"a",shape:"lathe",profile:[[0.1,0],[0.1,1],[0,1]]}]}),/radius 0/);
 assert.throws(()=>compileWorldForgeAssembly({name:"x",parts:[box("a",0),box("a",0)]}),/unique/);
 assert.throws(()=>compileWorldForgeAssembly({name:"x",parts:[{name:"a",shape:"teapot"}]}),/unknown shape/);
});
