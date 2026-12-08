import test from "node:test";
import assert from "node:assert/strict";
import {CAR_WHEEL_SPEC,CAR_WHEEL_TREAD_ROWS} from "./worldforge-car-wheel.mjs";

test("car tyre uses three staggered low-profile road-tread rows",()=>{
 assert.equal(CAR_WHEEL_TREAD_ROWS.length,3);
 assert.deepEqual(CAR_WHEEL_TREAD_ROWS.map(row=>row.count),[56,60,56]);
 assert.ok(CAR_WHEEL_TREAD_ROWS.every(row=>row.r>=.987&&row.d<=.016&&row.l<=.064&&row.w<=.085));
 assert.equal(CAR_WHEEL_TREAD_ROWS[1].phase,.5);
 assert.ok(CAR_WHEEL_TREAD_ROWS.every(row=>Math.abs(row.skew)>=.1));
 assert.ok(CAR_WHEEL_SPEC.components.some(component=>component.includes("road tread")));
});
