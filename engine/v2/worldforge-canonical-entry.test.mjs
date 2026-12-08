import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const viewer = read('./worldforge-reference.html');
const legacyAlias = read('./solo-ga-modeler.html');
const cartographer = read('./worldforge.html');
const multiview = read('./worldforge-multiview.html');

test('WorldForge reference modeler always boots the canonical compact Viewer v1.0', () => {
  assert.match(viewer, /document\.documentElement\.classList\.add\('picker-only'\)/);
  assert.match(viewer, /params\.get\('view'\)!=='picker'/);
  assert.match(viewer, /params\.set\('view','picker'\)/);
  assert.match(viewer, /location\.replace\(url\.href\)/);
  assert.match(viewer, /WORLD FORGE VIEWER · V1\.0 · ЭТАЛОН/);
});

test('legacy modeler alias redirects directly to the canonical viewer', () => {
  assert.match(legacyAlias, /http-equiv="refresh"[^>]*worldforge-reference\.html\?view=picker/);
  assert.match(legacyAlias, /location\.replace\("\.\/worldforge-reference\.html\?view=picker"\)/);
});

test('all in-repository modeler launch and return links target the canonical viewer', () => {
  assert.match(cartographer, /worldforge-reference\.html\?view=picker&q=/);
  assert.match(multiview, /worldforge-reference\.html\?view=picker/);
});
