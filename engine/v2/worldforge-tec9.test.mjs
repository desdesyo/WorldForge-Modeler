import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {TEC9_MODEL_ID,TEC9_ENVELOPE_MM,TEC9_COMPONENTS,auditTec9Manifest} from "./worldforge-tec9.mjs";

const source=readFileSync(new URL("./worldforge-tec9.mjs",import.meta.url),"utf8");
const authoring=readFileSync(new URL("../../scripts/tec9/commands.mjs",import.meta.url),"utf8");
const html=readFileSync(new URL("./worldforge-reference.html",import.meta.url),"utf8");

test("TEC-9 is a fresh, versioned, visual-only game asset with an approximate display envelope",()=>{
 const report=auditTec9Manifest();
 assert.equal(TEC9_MODEL_ID,"solo-tec9-exterior-r2");
 assert.equal(report.visualOnly,true);
 assert.deepEqual(TEC9_ENVELOPE_MM,{length:442,height:245,width:100});
 assert.ok(TEC9_COMPONENTS.includes("front cylindrical shroud"));
 assert.ok(TEC9_COMPONENTS.includes("forward magazine shell"));
 assert.ok(report.componentCount>=70);
 assert.ok(report.limitations.some(item=>item.includes("not a manufacturing model")));
});
test("TEC-9 uses bespoke profile lofts, swept shells, bevelled forms and PBR materials",()=>{
 assert.match(authoring,/function loft\(/);
 assert.match(authoring,/function sweep\(/);
 assert.match(authoring,/function box\(/);
 assert.match(authoring,/function disk\(/);
 assert.match(source,/new B\.PBRMaterial/);
 assert.match(source,/PBRMATERIAL_OPAQUE/);
 assert.match(source,/forceDepthWrite\s*=\s*true/);
 assert.match(source,/backFaceCulling\s*=\s*true/);
 assert.match(source,/visualOnly:\s*true/);
 assert.doesNotMatch(source,/notFunctional:\s*false/);
});
test("WorldForge exposes the new TEC-9 and keeps legacy model entries hidden",()=>{
 assert.match(html,/data-model="tec9"/);
 assert.match(html,/createTec9Model\(B,scene\)/);
 assert.match(html,/20261228-tec9-authored-r2/);
 assert.match(html,/data-model\]:not\(\[data-model="tec9"\]\)/);
 assert.match(html,/if\(startupModel==='tec9'\)/);
});
