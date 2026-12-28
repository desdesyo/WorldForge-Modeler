import test from "node:test";
import assert from "node:assert/strict";
import {
  commands, TEC9_CLASSIC_MODEL_ID, TEC9_CLASSIC_ENVELOPE_MM,
  TEC9_CLASSIC_COMPONENTS, getTec9ClassicManifest, getWorldForgeTypedCommands,
  getTec9ClassicViewmodelCommands, TEC9_CLASSIC_VIEWMODEL_MODEL_ID
} from "../../scripts/tec9/classic-authoring.mjs";
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs";

test("classic TEC-9 is a new clean-scene visual prop with the agreed envelope",()=>{
  const manifest=getTec9ClassicManifest();
  assert.equal(TEC9_CLASSIC_MODEL_ID,"tec9-classic-authored-01");
  assert.equal(manifest.visualOnly,true);
  assert.equal(manifest.functional,false);
  assert.equal(TEC9_CLASSIC_ENVELOPE_MM.length,318);
  assert.ok(manifest.componentCount>=50);
  assert.ok(TEC9_CLASSIC_COMPONENTS.some(name=>name.includes("upper receiver shell")));
  assert.ok(TEC9_CLASSIC_COMPONENTS.some(name=>name.includes("perforated shroud outer shell")));
  assert.ok(TEC9_CLASSIC_COMPONENTS.some(name=>name.includes("angled pistol grip shell")));
  assert.ok(TEC9_CLASSIC_COMPONENTS.some(name=>name.includes("forward magazine shell")));
  assert.ok(TEC9_CLASSIC_COMPONENTS.every(name=>!/(AK-74|AK74|R[1-4])/i.test(name)));
});

test("classic TEC-9 exposes only complete typed mesh commands with PBR materials",()=>{
  const typed=getWorldForgeTypedCommands();
  assert.equal(typed.length,commands.length);
  assert.ok(typed.length>=50);
  for(const command of typed){
    assert.equal(command.op,"GEOMETRY.CREATE_MESH",command.name);
    assert.ok(command.material && typeof command.material==="object",command.name);
    assert.ok(typeof command.material.color==="string",command.name);
    assert.ok(Number.isFinite(command.material.metallic),command.name);
    assert.ok(Number.isFinite(command.material.roughness),command.name);
    assert.ok(command.positions.length>=24,command.name);
    assert.ok(command.indices.length>=36,command.name);
    assert.ok(command.positions.every(Number.isFinite),command.name);
    assert.ok(command.indices.every(i=>Number.isInteger(i)&&i>=0&&i<command.positions.length/3),command.name);
    assert.equal(command.uvs.length,command.positions.length/3*2,command.name+" UV0 count");
    assert.ok(command.uvs.every(value=>Number.isFinite(value)&&value>=0&&value<=1),command.name+" UV0 range");
  }
});

test("viewmodel is derived from the same authored components with camera-forward orientation",()=>{
  const view=getTec9ClassicViewmodelCommands({scale:1.3,offset:{x:0,y:0,z:0},prefix:"VIEW | "});
  assert.equal(TEC9_CLASSIC_VIEWMODEL_MODEL_ID,"tec9-classic-viewmodel-01");
  assert.equal(view.length,commands.length);
  assert.ok(view.every(command=>command.name.startsWith("VIEW | ")));
  assert.ok(view.every(command=>{
    const source=commands.find(item=>item.name===command.name.slice("VIEW | ".length));
    return !!source&&command.positions.length===source.positions.length;
  }));
  assert.ok(view.every(command=>command.uvs.length===command.positions.length/3*2));
  assert.ok(view.every(command=>command.positions.every(Number.isFinite)));
});

test("each authored component is a closed finite mesh without degenerate topology",()=>{
  for(const command of commands){
    const audit=inspectTriangleGeometry(command.positions,command.indices,{
      expectedClosed:true,
      detectSelfIntersections:true
    });
    assert.equal(audit.valid,true,command.name+": "+audit.warnings.join("; "));
    assert.equal(audit.closed,true,command.name+" must be closed");
    assert.equal(audit.nonManifoldEdges,0,command.name+" non-manifold edges");
    assert.equal(audit.duplicateTriangles,0,command.name+" duplicate triangles");
    assert.equal(audit.selfIntersectionAuditComplete,true,command.name+" intersection audit incomplete");
  }
});

test("the asset has no operating internals or functional mechanism geometry",()=>{
  const names=commands.map(command=>command.name).join(" ").toLowerCase();
  assert.doesNotMatch(names,/bolt|firing|feed|chamber|spring|sear|trigger mechanism|internal channel/);
});
