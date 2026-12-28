import test from "node:test";
import assert from "node:assert/strict";
import { commands, TEC9_ENVELOPE_MM, TEC9_SILHOUETTE_COMPONENTS, TEC9_SILHOUETTE_ORIENTATION } from "../../scripts/tec9/silhouette-commands.mjs";

test("classic full-size TEC-9 silhouette uses the planned 318 mm envelope",()=>{
  assert.deepEqual(TEC9_ENVELOPE_MM,{length:318,height:304,width:52});
});

test("silhouette axis orientation matches the profile reference convention",()=>{
  assert.deepEqual(TEC9_SILHOUETTE_ORIENTATION,{muzzleSide:"positive-x",gripSide:"negative-x",magazineSide:"center"});
  const xBounds=command=>({min:Math.min(...command.positions.filter((_,i)=>i%3===0)),max:Math.max(...command.positions.filter((_,i)=>i%3===0))});
  const shroud=commands.find(command=>command.name.includes("front shroud"));
  const grip=commands.find(command=>command.name.includes("angled grip"));
  assert.ok(xBounds(shroud).min>0);
  assert.ok(xBounds(grip).max<0);
});

test("silhouette is a fresh eight-part exterior-only typed package",()=>{
  assert.equal(commands.length,8);
  assert.equal(TEC9_SILHOUETTE_COMPONENTS.length,8);
  assert.ok(commands.every(command=>command.op==="GEOMETRY.CREATE_MESH"));
  assert.ok(commands.every(command=>command.material&&typeof command.material==="object"));
  assert.ok(commands.every(command=>/^#[0-9a-f]{6}$/i.test(command.material.color||"")));
  assert.ok(commands.every(command=>Number.isFinite(command.material.roughness)&&Number.isFinite(command.material.metallic)));
  assert.ok(commands.every(command=>!Object.hasOwn(command,"materialRole")));
});

test("all silhouette meshes have finite indexed closed-shell input",()=>{
  for(const command of commands){
    assert.ok(command.positions.length>=24,command.name);
    assert.equal(command.positions.length%3,0,command.name);
    assert.ok(command.positions.every(Number.isFinite),command.name);
    assert.ok(command.indices.length>=36,command.name);
    assert.equal(command.indices.length%3,0,command.name);
    const vertexCount=command.positions.length/3;
    assert.ok(command.indices.every(index=>Number.isInteger(index)&&index>=0&&index<vertexCount),command.name);
  }
});
