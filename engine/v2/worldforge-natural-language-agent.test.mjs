import test from "node:test";
import assert from "node:assert/strict";
import {analyzeWorldForgeRequest,critiqueWorldForgeResult} from "./worldforge-natural-language-agent.mjs";
test("Russian and English object descriptions are decomposed into named typed components",()=>{
 for(const [prompt,id,count] of [["Сделай деревянный стол","table",6],["Create a chair","chair",7],["Смоделируй красную кружку","mug",2],["Сделай большую кружку","mug",2],["Создай стеклянную бутылку","bottle",1],["Построй монитор","monitor",4]]){
  const plan=analyzeWorldForgeRequest({prompt});assert.equal(plan.status,"ready",prompt);assert.equal(plan.object.id,id);assert.equal(plan.commands.length,count);assert.ok(plan.commands.every(c=>c.op==="GEOMETRY.CREATE_MESH"&&c.positions.length>=9&&c.indices.length>=3));
 }
});
test("unsupported and ambiguous object descriptions ask for clarification instead of guessing",()=>{
 assert.equal(analyzeWorldForgeRequest({prompt:"Сделай что-нибудь красивое"}).status,"needs_input");
 assert.equal(analyzeWorldForgeRequest({prompt:"Сделай стол и стул"}).status,"needs_input");
});
test("critique reports missing geometry components and requires a passing audit",()=>{
 const plan=analyzeWorldForgeRequest({prompt:"Сделай стол"});const first=critiqueWorldForgeResult(plan,{createdNames:plan.expected.componentNames.slice(1),audit:{passed:true}});
 assert.equal(first.passed,false);assert.equal(first.missingComponents.length,1);assert.equal(first.corrections.length,1);
 const good=critiqueWorldForgeResult(plan,{createdNames:plan.expected.componentNames,audit:{passed:true}});assert.equal(good.passed,true);
});

test("Russian colors and explicit dimensions become model parameters",()=>{
 assert.equal(analyzeWorldForgeRequest({prompt:"Смоделируй красную кружку"}).object.color,"#b83232");
 assert.equal(analyzeWorldForgeRequest({prompt:"Сделай синюю бутылку"}).object.color,"#285a9b");
 const sized=analyzeWorldForgeRequest({prompt:"Сделай стол шириной 120 см"});
 assert.equal(sized.object.dimensions.width,1.2);
 const top=sized.commands.find(command=>command.name==="Столешница");
 assert.ok(top.positions.some(value=>Math.abs(value)===0.6));
});

test("independent width, height and depth constraints scale only their matching axes",()=>{
 const plan=analyzeWorldForgeRequest({prompt:"Сделай стол шириной 120 см высотой 90 см глубиной 60 см"});
 assert.equal(plan.status,"ready");
 assert.deepEqual(plan.object.dimensions,{width:1.2,height:.9,depth:.6});
 const top=plan.commands.find(command=>command.name==="Столешница");
 assert.ok(Math.abs(Math.max(...top.positions.filter((_,i)=>i%3===0))-0.6)<1e-6);
 assert.ok(Math.abs(Math.max(...top.positions.filter((_,i)=>i%3===1))-0.045*(.9/.805))<1e-4);
 assert.ok(Math.abs(Math.max(...top.positions.filter((_,i)=>i%3===2))-0.3)<1e-6);
});
test("semantic attachments are composed from natural language and included in the contract",()=>{
 const chair=analyzeWorldForgeRequest({prompt:"Сделай деревянный стул с подлокотниками"});
 assert.equal(chair.status,"ready");
 assert.ok(chair.expected.componentNames.includes("Левый подлокотник"));
 assert.ok(chair.expected.componentNames.includes("Правый подлокотник"));
 const table=analyzeWorldForgeRequest({prompt:"Сделай стол с двумя выдвижными ящиками"});
 assert.equal(table.expected.componentNames.filter(name=>name.startsWith("Выдвижной ящик")).length,2);
});

test("freeform assembly composes multiple primitives and resolves spatial relations",()=>{
 const plan=analyzeWorldForgeRequest({prompt:"Собери конструкцию из куба и цилиндра сверху"});
 assert.equal(plan.status,"ready");assert.equal(plan.object.id,"assembly");assert.equal(plan.commands.length,2);
 assert.ok(plan.commands.every(command=>command.op==="GEOMETRY.CREATE_MESH"));
 assert.ok(plan.commands[1].position.y>plan.commands[0].position.y);
});
test("freeform assembly parses repeated primitive counts and side placement",()=>{
 const plan=analyzeWorldForgeRequest({prompt:"Создай два куба и сферу справа"});
 assert.equal(plan.status,"ready");assert.equal(plan.commands.length,3);
 assert.ok(plan.commands[2].position.x>plan.commands[1].position.x);
});
test("freeform assembly supports cone and ring primitives",()=>{
 const plan=analyzeWorldForgeRequest({prompt:"Сделай конструкцию: конус, кольцо сверху"});
 assert.equal(plan.status,"ready");assert.equal(plan.commands.length,2);
 assert.ok(plan.commands[1].position.y>plan.commands[0].position.y);
});
