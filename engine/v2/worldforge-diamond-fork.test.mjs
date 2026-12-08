import test from "node:test";
import assert from "node:assert/strict";
import { DIAMOND_FORK_SPEC, buildDiamondForkTineProfiles } from "./worldforge-diamond-fork.mjs";

test("diamond fork has four shortened, gently curved tine profiles", () => {
  const tines = buildDiamondForkTineProfiles();
  assert.equal(tines.length, 4);
  assert.deepEqual(tines.map(tine => tine.index), [0, 1, 2, 3]);
  assert.equal(DIAMOND_FORK_SPEC.tineCount, 4);
  assert.equal(DIAMOND_FORK_SPEC.tineLength, .70);
  assert.equal(DIAMOND_FORK_SPEC.tipSweep, .071);
  assert.ok(DIAMOND_FORK_SPEC.overallLength >= 2.9 && DIAMOND_FORK_SPEC.overallLength <= 3.1);
  for (const tine of tines) {
    const p = tine.profile;
    assert.equal(p.length, 8);
    assert.ok(p.at(-1).y - p[0].y < .82, "tine should not retain the excessive original length");
    assert.ok(p.at(-1).z < p[0].z - .04, "tine must have a visible but controlled curve");
    assert.ok(Math.abs(p.at(-1).x) < Math.abs(p[0].x), "tip should taper slightly inward");
    for (const ring of p) {
      assert.ok([ring.x,ring.y,ring.z,ring.rx,ring.rz].every(Number.isFinite));
      assert.ok(ring.rx > 0 && ring.rz > 0);
    }
  }
});
