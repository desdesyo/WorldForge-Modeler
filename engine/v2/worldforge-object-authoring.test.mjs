import test from "node:test";
import assert from "node:assert/strict";
import { interpretWorldForgeDescription } from "./worldforge-gamer-language.mjs";
import { compileWorldForgeObjectAuthoringPlan } from "./worldforge-object-authoring.mjs";
import { planWorldForgeProduction } from "./worldforge-production-agent.mjs";
import { validateWorldForgeCommand } from "./worldforge-command-database.mjs";

function assertClosedOutwardMesh(mesh) {
  const edges = new Map();
  let volume = 0;
  for (let offset=0; offset<mesh.indices.length; offset+=3) {
    const tri=mesh.indices.slice(offset,offset+3);
    const p=tri.map(index=>mesh.positions.slice(index*3,index*3+3));
    volume += (p[0][0]*(p[1][1]*p[2][2]-p[1][2]*p[2][1])+
      p[0][1]*(p[1][2]*p[2][0]-p[1][0]*p[2][2])+
      p[0][2]*(p[1][0]*p[2][1]-p[1][1]*p[2][0]))/6;
    for(let edge=0;edge<3;edge++){
      const a=tri[edge],b=tri[(edge+1)%3],key=a<b?a+":"+b:b+":"+a;
      const state=edges.get(key)||{count:0,winding:0};
      state.count++;state.winding+=a<b?1:-1;edges.set(key,state);
    }
  }
  assert.ok(volume>1e-10,"mesh must have positive outward signed volume");
  assert.ok([...edges.values()].every(edge=>edge.count===2&&edge.winding===0),"mesh must be a closed, consistently wound manifold");
}


test("stool request is decomposed into an editable seat, four separate legs and four connecting rails", () => {
  const semanticInterpretation = interpretWorldForgeDescription("Create a complete wooden workshop stool with a thick square seat, four sturdy legs and four horizontal support rails.");
  assert.ok(semanticInterpretation.objects.some(item => item.id === "furniture.stool"));
  const plan = compileWorldForgeObjectAuthoringPlan({ semanticInterpretation, planId: "stool-capstone" });
  assert.equal(plan.status, "ready");
  assert.equal(plan.scene.id, "object.furniture.stool");
  assert.equal(plan.expected.meshCount, 9);
  assert.deepEqual(plan.expected.requiredRoles, { seat: 1, leg: 4, "horizontal-support-rail": 4 });
  assert.deepEqual(plan.expected.proportions, { seatWidth: 0.42, seatDepth: 0.42, seatThickness: 0.055, totalHeight: 0.46, legHeight: 0.405 });
  assert.equal(new Set(plan.expected.meshNames).size, 9);
  for (const command of plan.commands) assert.doesNotThrow(() => validateWorldForgeCommand(command), command.op + " " + (command.name || command.objectId || ""));
  for (const mesh of plan.commands.filter(command => command.op === "GEOMETRY.CREATE_MESH")) assertClosedOutwardMesh(mesh);
  assert.equal(plan.geometryGenerated, false);
  assert.equal(plan.completionClaimAllowed, false);
});

test("stool geometry is purpose-built, bounded and contains a softened seat surface", () => {
  const semanticInterpretation = interpretWorldForgeDescription("Смоделируй деревянный табурет");
  const plan = compileWorldForgeObjectAuthoringPlan({ semanticInterpretation });
  const meshes = plan.commands.filter(command => command.op === "GEOMETRY.CREATE_MESH");
  const seat = meshes.find(mesh => mesh.name === "stool_seat");
  assert.ok(seat.positions.length / 3 > 100);
  const extents = [0,1,2].map(axis => Math.max(...seat.positions.filter((_,index)=>index%3===axis))-Math.min(...seat.positions.filter((_,index)=>index%3===axis)));
  assert.ok(Math.abs(extents[0]-0.42)<1e-6 && Math.abs(extents[1]-0.055)<1e-6 && Math.abs(extents[2]-0.42)<1e-6, "seat must be a realistically proportioned square slab");
  assert.ok(seat.indices.length / 3 > 100);
  assert.ok(meshes.every(mesh => mesh.positions.every(Number.isFinite) && mesh.indices.every(index => Number.isInteger(index))));
  assert.ok(meshes.every(mesh => mesh.positions.length / 3 <= 20000 && mesh.indices.length / 3 <= 40000));
  assert.equal(meshes.filter(mesh => mesh.name.startsWith("stool_leg_")).length, 4);
  assert.equal(meshes.filter(mesh => mesh.name.startsWith("stool_rail_")).length, 4);
});

test("Production Agent routes a natural-language stool request to the typed object authoring pipeline", () => {
  const result = planWorldForgeProduction({ prompt: "Create a complete wooden workshop stool with four legs and four horizontal support rails." });
  assert.equal(result.status, "ready");
  assert.equal(result.route, "scene-authoring");
  assert.equal(result.method, "component-based-typed-object-authoring");
  assert.equal(result.sceneAuthoringPlan.scene.id, "object.furniture.stool");
  assert.equal(result.geometryGenerated, false);
  assert.ok(result.sceneAuthoringPlan.commands.some(command => command.op === "GEOMETRY.CREATE_MESH"));
});
