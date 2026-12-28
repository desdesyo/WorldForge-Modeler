import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { depthRange } from './worldforge-depth-range.mjs';

const step16 = (d, near, far) => d * d * (far - near) / (near * far * 65536);
test('a rifle-sized model keeps sub-millimetre 16-bit depth steps', () => {
  for (const distance of [0.52, 1, 1.6, 3, 10]) {
    const { near, far } = depthRange(distance, 0.5);
    assert.ok(near < far);
    assert.ok(step16(distance, near, far) < 0.00025, 'distance ' + distance);
  }
  assert.ok(step16(1.6, 0.01, 1000) > 0.003, 'old range must be the positive control');
});
test('the whole model stays inside the range', () => {
  const { near, far } = depthRange(1.6, 0.5);
  assert.ok(near <= 1.1 && far >= 2.1);
});
test('the viewer installs the range and asks for a 24-bit depth buffer, old projects stay hidden', async () => {
  const html = await readFile(new URL('./worldforge-reference.html', import.meta.url), 'utf8');
  assert.match(html, /installDepthRange\(scene,camera,\(\)=>activeModelRoot\)/);
  assert.match(html, /new B\.Engine\(\$\('view'\),true,\{antialias:true,stencil:true\}\)/);
  const index = JSON.parse(await readFile(new URL('./generated/worldforge-projects/index.json', import.meta.url), 'utf8'));
  const visible = index.projects.filter(p => !index.hiddenProjects.includes(p.id)).map(p => p.id);
  assert.ok(visible.includes('ak74-classic-01'));
  for (const id of ['worldforge-stool-01', 'knife-01']) assert.ok(!visible.includes(id), id + ' stays hidden');
});

test('geometry repair keeps the correct winding of meshes under a mirrored glTF root', async () => {
  const { repairWorldForgeGeometry } = await import('./worldforge-quality-gate.mjs');
  const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  const outward = [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]; // positive volume: correct in glTF space
  const BABYLON = { SubMesh: { AddToMesh() {} }, VertexBuffer: { PositionKind: 'position', NormalKind: 'normal' } };
  const make = determinant => { let indices = outward.slice(); return {
    name: 'm', getVerticesData: () => positions, getIndices: () => indices, setIndices: v => { indices = v; },
    computeWorldMatrix: () => ({ determinant: () => determinant }), setVerticesData() {}, isVerticesDataPresent: () => false,
  }; };
  assert.equal(repairWorldForgeGeometry(BABYLON, [make(-1)]).meshesRepaired, 0);
  assert.equal(repairWorldForgeGeometry(BABYLON, [make(1)]).meshesRepaired, 1);
});
