import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedWorldForgeDrawingUrl } from './worldforge-reference-store.mjs';

test('canonical drawing import accepts only images under the repository main logs path',()=>{
  assert.equal(isAllowedWorldForgeDrawingUrl('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/logs/IMG_20261205_193101.jpg'),true);
  assert.equal(isAllowedWorldForgeDrawingUrl('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/logs/plan.webp'),true);
  assert.equal(isAllowedWorldForgeDrawingUrl('https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/playside.png'),true);
  assert.equal(isAllowedWorldForgeDrawingUrl('https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/backside.png'),true);
});

test('canonical drawing import rejects arbitrary hosts, branches and paths',()=>{
  for(const url of [
    'http://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/logs/plan.jpg',
    'https://example.com/desdesyo/WorldForge-Modeler/main/logs/plan.jpg',
    'https://raw.githubusercontent.com/other/repo/main/logs/plan.jpg',
    'https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/dev/logs/plan.jpg',
    'https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/worldforge.html',
    'https://raw.githubusercontent.com/desdesyo/CSS-Bot-Community/main/logs/other.png',
    'javascript:alert(1)'
  ])assert.equal(isAllowedWorldForgeDrawingUrl(url),false,url);
});
