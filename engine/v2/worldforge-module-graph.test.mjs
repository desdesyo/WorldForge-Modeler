import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const base = new URL('./', import.meta.url);
const html = fs.readFileSync(new URL('worldforge-reference.html', base), 'utf8');
const staticImport = /^\s*(?:import|export)\b[^'"\n;]*?(?:from\s*)?['"](\.[^'"]+)['"]/gm;
const pageImport = /\bimport\b[^'"\n;()]*?['"](\.[^'"]+)['"]\s*;/g;

// Every URL the browser requests for the Modeler page, following static imports.
function moduleUrls() {
  const seen = new Set();
  const queue = [...html.matchAll(pageImport)].map(m => new URL(m[1], base).href);
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const file = new URL(url);
    file.search = '';
    for (const m of fs.readFileSync(file, 'utf8').matchAll(staticImport)) queue.push(new URL(m[1], url).href);
  }
  return [...seen].sort();
}

test('each module is requested under one URL, so it loads and runs once', () => {
  const files = moduleUrls().map(url => url.split('?')[0]);
  assert.deepEqual(files.filter((file, i) => files.indexOf(file) !== i), []);
});

test('modulepreload links match the static import graph exactly', () => {
  const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => new URL(m[1], base).href).sort();
  assert.deepEqual(preloads, moduleUrls());
});
