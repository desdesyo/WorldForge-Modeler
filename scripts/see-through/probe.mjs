// Finds see-through faces: every model is rendered normally (back faces culled) and again with every face
// drawn from both sides. A correct solid looks identical; holes and inside-out parts show up as differences.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd(), out = path.resolve(process.env.OUT || 'docs/evidence/see-through');
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root + path.sep)) throw new Error('blocked');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(4178, '127.0.0.1', r));
const base = 'http://127.0.0.1:4178/engine/v2/worldforge-reference.html';
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const html = await readFile('engine/v2/worldforge-reference.html', 'utf8');
const builtins = [...new Set([...html.matchAll(/data-model="([^"]+)"/g)].map(m => m[1]))];
const shared = JSON.parse(await readFile('engine/v2/generated/worldforge-projects/index.json', 'utf8')).projects.map(p => p.id);
const only = process.env.ONLY?.split(',');
const cases = [
  ...shared.flatMap(id => [{ id, way: 'viewer', query: '?view=picker&wfui=1.0&project=' + id }, { id, way: 'editor', query: '?view=editor&wfui=1.0&editProject=' + id }]),
  ...builtins.map(id => ({ id, way: 'menu', query: '?view=editor&wfui=1.0', click: true })),
].filter(c => !only || only.includes(c.id));
await mkdir(out, { recursive: true });
const report = [];
for (const c of cases) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const entry = { id: c.id, way: c.way };
  try {
    await page.route('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/**', async route => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname.split('/main/')[1]);
      try { await route.fulfill({ body: await readFile(path.join(root, rel)), headers: { 'access-control-allow-origin': '*' } }); }
      catch { await route.fulfill({ status: 404 }); }
    });
    await page.goto(base + c.query, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.worldForgeCommandCenter && !!window.__WORLDFORGE_REFERENCE__, null, { timeout: 90000 });
    if (c.click) await page.evaluate(id => document.querySelector(`[data-model="${id}"]`).click(), c.id);
    await page.waitForFunction(() => window.__WORLDFORGE_REFERENCE__.activeModelRoot?.getChildMeshes(false).some(m => m.getTotalVertices()), null, { timeout: 90000 });
    await page.waitForTimeout(6000);
    Object.assign(entry, await page.evaluate(async () => {
      const R = window.__WORLDFORGE_REFERENCE__, scene = R.scene, engine = scene.getEngine(), camera = R.camera, model = R.activeModelRoot;
      engine.stopRenderLoop();
      const meshes = model.getChildMeshes(false).filter(m => m.getTotalVertices() && m.isEnabled() && m.isVisible);
      const own = new Set(meshes);
      for (const m of scene.meshes) if (!own.has(m)) m.setEnabled(false);
      const materials = [...new Set(meshes.flatMap(m => m.material ? (m.material.subMaterials || [m.material]) : []).filter(Boolean))];
      const transparent = materials.filter(m => m.alpha < .985 || m.transparencyMode === 2 || m.opacityTexture).map(m => m.name);
      const b = model.getHierarchyBoundingVectors(true), size = b.max.subtract(b.min).length();
      camera.lowerRadiusLimit = null; camera.upperRadiusLimit = null; camera.setTarget(b.min.add(b.max).scale(.5));
      camera.radius = size * 1.15; camera.minZ = size / 200;
      scene.clearColor.set(1, 0, 1, 1);
      const canvas = engine.getRenderingCanvas(), pad = document.createElement('canvas'), ctx = pad.getContext('2d', { willReadFrequently: true });
      const shot = () => { scene.render(); scene.render(); const url = canvas.toDataURL(); return new Promise(done => { const img = new Image(); img.onload = () => { pad.width = img.width; pad.height = img.height; ctx.drawImage(img, 0, 0); done({ url, data: ctx.getImageData(0, 0, img.width, img.height).data }); }; img.src = url; }); };
      const saved = materials.map(m => [m.backFaceCulling, m.twoSidedLighting]);
      await scene.whenReadyAsync();
      let worst = { fraction: -1 };
      for (const beta of [.55, 1.35, 2.4]) for (let k = 0; k < 8; k++) {
        camera.alpha = k * Math.PI / 4 + .1; camera.beta = beta;
        const normal = await shot();
        materials.forEach(m => { m.backFaceCulling = false; m.twoSidedLighting = true; });
        const both = await shot();
        materials.forEach((m, i) => { m.backFaceCulling = saved[i][0]; m.twoSidedLighting = saved[i][1]; });
        let diff = 0, area = 0;
        for (let i = 0; i < both.data.length; i += 4) {
          const bg = d => d[i] > 245 && d[i + 1] < 10 && d[i + 2] > 245;
          if (!bg(both.data) || !bg(normal.data)) area++;
          if (Math.abs(both.data[i] - normal.data[i]) + Math.abs(both.data[i + 1] - normal.data[i + 1]) + Math.abs(both.data[i + 2] - normal.data[i + 2]) > 30) diff++;
        }
        const fraction = diff / Math.max(1, area);
        if (fraction > worst.fraction) worst = { fraction, alpha: k, beta, normal: normal.url, both: both.url };
      }
      return { meshes: meshes.length, transparent, worst };
    }));
    for (const kind of ['normal', 'both']) {
      if (entry.worst.fraction > .004) await writeFile(path.join(out, `${c.id}.${c.way}.${kind}.png`), Buffer.from(entry.worst[kind].split(',')[1], 'base64'));
      delete entry.worst[kind];
    }
  } catch (error) { entry.error = String(error.message).slice(0, 300); }
  report.push(entry);
  console.log(JSON.stringify(entry));
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n');
  await page.close();
}
await browser.close(); server.close();
