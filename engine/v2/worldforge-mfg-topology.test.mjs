import test from "node:test";
import assert from "node:assert/strict";
import {inspectMfgTopology,assertMfgClosedManifold} from "./worldforge-mfg-topology.mjs";
const tetra={positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
test("topology inspection recognizes a closed tetrahedron",()=>{const r=inspectMfgTopology(tetra);assert.equal(r.isClosedManifold,true);assert.equal(r.boundaryEdgeCount,0);assert.equal(r.nonManifoldEdgeCount,0);assert.equal(r.triangleCount,4);assertMfgClosedManifold(tetra);});
test("topology inspection reports boundary and non-manifold edges",()=>{const open={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]};const r=inspectMfgTopology(open);assert.equal(r.boundaryEdgeCount,3);assert.throws(()=>assertMfgClosedManifold(open),/closed manifold/i);const bad={positions:[0,0,0,1,0,0,0,1,0,0,-1,0,0,0,1],indices:[0,1,2,1,0,3,0,1,4]};assert.equal(inspectMfgTopology(bad).nonManifoldEdgeCount,1);});
test("topology inspection rejects invalid indices and degenerate triangles",()=>{assert.throws(()=>inspectMfgTopology({positions:[0,0,0],indices:[0,1,2]}),/out-of-range/i);const g={positions:[0,0,0,1,0,0,2,0,0],indices:[0,1,2]};assert.equal(inspectMfgTopology(g).degenerateFaceCount,1);});
