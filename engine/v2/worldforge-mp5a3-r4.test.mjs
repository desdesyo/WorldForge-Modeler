import test from "node:test";
import assert from "node:assert/strict";
import {buildMP5A3R4Geometry,MP5A3_R4_REFERENCE} from "./worldforge-mp5a3-r4.mjs";

test("fixed-stock MP5 reference remains a fixed-stock variant with a full-width rounded polymer body",()=>{
 const g=buildMP5A3R4Geometry();
 assert.equal(MP5A3_R4_REFERENCE.variant,"fixed-stock MP5 reference variant as pictured; match source geometry rather than force a retractable A3 stock");
 const stock=g.meshes.find(mesh=>mesh.name==="fixed-stock-body");
 const buttpad=g.meshes.find(mesh=>mesh.name==="fixed-stock-buttpad");
 assert.ok(stock&&buttpad);
 const z=stock.positions.filter((_,i)=>i%3===2),x=stock.positions.filter((_,i)=>i%3===0),y=stock.positions.filter((_,i)=>i%3===1);
 const depth=Math.max(...z)-Math.min(...z),length=Math.max(...x)-Math.min(...x),height=Math.max(...y)-Math.min(...y);
 assert.ok(depth>=.059,"stock body should have near full receiver-width depth");
 assert.ok(length>=.25,"fixed stock should retain its reference length");
 assert.ok(height>=.145,"stock cheek and butt should have a visibly full profile");
});
