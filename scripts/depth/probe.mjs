// A/B on the real viewer: the same frames with a 16-bit and a 32-bit depth buffer,
// with the new fitted range and with the old 0.01..1000 range (positive control).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const ID = process.env.PROJECT_ID || 'ak74-classic-01';
if (!/^[a-z0-9][a-z0-9._-]{2,63}$/i.test(ID)) throw new Error('bad PROJECT_ID');
const root = process.cwd(), out = path.resolve('evidence', ID);
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root + path.sep)) throw new Error('blocked');
    // Positive control: serve the geometry repair as it was before the fix.
    let body = await readFile(process.env.OLD_GATE && file.endsWith('worldforge-quality-gate.mjs') ? process.env.OLD_GATE : file);
    // Probe only: the command-only guard hides the scene, so the served copy hands it to this script.
    if (file.endsWith('worldforge-reference.html')) body = body.toString().replace('drawTrace();engine.runRenderLoop(', 'window.__PROBE__={B,scene,camera,engine};drawTrace();engine.runRenderLoop(');
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(4178, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
await mkdir(out, { recursive: true });
const report = {};
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**', async route => {
    const rel = new URL(route.request().url()).pathname.split('/main/')[1];
    try { await route.fulfill({ body: await readFile(path.join(root, rel)), headers: { 'access-control-allow-origin': '*' } }); }
    catch { await route.fulfill({ status: 404 }); }
  });
  await page.goto('http://127.0.0.1:4178/engine/v2/worldforge-reference.html?view=picker&wfui=1.0&project=' + ID);
  await page.waitForFunction(() => window.__WORLDFORGE_WORKSPACE__?.activeModel?.meshCount > 0, null, { timeout: 120000 });
  await page.waitForTimeout(8000);
  report.menu = await page.evaluate(() => ({
    modelPickerShown: !!document.querySelector('.model-picker')?.offsetParent,
    projects: [...document.querySelector('#viewerProjectSelect').options].map(o => o.value),
  }));
  await page.screenshot({ path: path.join(out, 'phone.png') });
  Object.assign(report, await page.evaluate(async () => {
    const { B, scene, camera, engine } = window.__PROBE__, gl = engine._gl;
    const meshes = scene.meshes.filter(m => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0);
    const info = {
      contextDepthBits: gl.getParameter(gl.DEPTH_BITS), contextStencilBits: gl.getParameter(gl.STENCIL_BITS),
      alphaBlendedMeshes: meshes.filter(m => m.material?.needAlphaBlendingForMesh?.(m)).map(m => m.name),
    };
    engine.stopRenderLoop();
    info.windingRepair = (() => { let node = meshes.find(m => m.name !== 'grid'); while (node?.parent) node = node.parent; const r = node?.metadata?.worldForgeGeometryRepair; return { meshesRepaired: r?.meshesRepaired, flipped: r?.details?.filter(d => d.windingFlipped).length }; })();
    const width = 390, height = 844;
    const target = format => {
      const rt = new B.RenderTargetTexture('probe' + format, { width, height }, scene, false, true, 0, false, 1, false);
      rt.renderList = meshes; rt.clearColor = new B.Color4(0, 1, 0, 1); rt.activeCamera = camera;
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer); gl.renderbufferStorage(gl.RENDERBUFFER, gl[format], width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.renderTarget._framebuffer);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + format);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return rt;
    };
    const low = target('DEPTH_COMPONENT16'), high = target('DEPTH_COMPONENT32F');
    const shot = async rt => {
      scene.customRenderTargets = [rt];
      for (let i = 0; i < 2; i++) { engine.beginFrame(); scene.render(); engine.endFrame(); }
      return new Uint8Array((await rt.readPixels()).buffer.slice(0));
    };
    const base = camera.radius;
    const sweep = async () => {
      let worst = 0, sum = 0, n = 0, painted = 1;
      for (const radius of [camera.lowerRadiusLimit, base, base * 2.5]) for (const beta of [.6, 1.3, 2.2]) for (let a = 0; a < 8; a++) {
        camera.alpha = a * Math.PI / 4 + .1; camera.beta = beta; camera.radius = radius;
        const x = await shot(low), y = await shot(high);
        let diff = 0, fg = 0;
        for (let i = 0; i < y.length; i += 4) {
          if (y[i] === 0 && y[i + 1] === 255 && y[i + 2] === 0) continue;
          fg++;
          if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 30) diff++;
        }
        const f = fg ? diff / fg : 1; worst = Math.max(worst, f); sum += f; n++; painted = Math.min(painted, fg / (width * height));
      }
      camera.alpha = -Math.PI / 2 + .5; camera.beta = 1.25; camera.radius = camera.lowerRadiusLimit * 2;
      const pixels = await shot(low), c = document.createElement('canvas'); c.width = width; c.height = height;
      const image = c.getContext('2d').createImageData(width, height);
      for (let row = 0; row < height; row++) image.data.set(pixels.subarray(row * width * 4, (row + 1) * width * 4), (height - 1 - row) * width * 4);
      c.getContext('2d').putImageData(image, 0, 0);
      return { png: c.toDataURL(), baseRadius: base, poses: n, worst, mean: sum / n, minPainted: painted };
    };
    // Faces seen from outside only: drawing both sides must change nothing.
    info.culling = await (async () => {
      const low2 = target('DEPTH_COMPONENT32F'), materials = [...new Set(meshes.map(m => m.material).filter(Boolean))], saved = materials.map(m => m.backFaceCulling);
      let worst = 0, sum = 0, n = 0; const base = camera.radius;
      for (const beta of [.6, 1.3, 2.2]) for (let a = 0; a < 8; a++) {
        camera.alpha = a * Math.PI / 4 + .1; camera.beta = beta; camera.radius = camera.lowerRadiusLimit * 2;
        const x = await shot(high); materials.forEach(m => { m.backFaceCulling = false; });
        const y = await shot(low2); materials.forEach((m, i) => { m.backFaceCulling = saved[i]; });
        let diff = 0, fg = 0;
        for (let i = 0; i < y.length; i += 4) {
          if (y[i] === 0 && y[i + 1] === 255 && y[i + 2] === 0) continue;
          fg++;
          if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 30) diff++;
        }
        const f = diff / Math.max(1, fg); worst = Math.max(worst, f); sum += f; n++;
      }
      camera.radius = base;
      return { poses: n, worst, mean: sum / n };
    })();
    info.fitted = await sweep();
    info.fittedRange = [camera.minZ, camera.maxZ];
    scene.onBeforeRenderObservable.clear();
    camera.minZ = .01; camera.maxZ = 1000;
    info.oldRange = await sweep();
    return info;
  }));
  for (const key of ['fitted', 'oldRange']) {
    await writeFile(path.join(out, key + '-16bit.png'), Buffer.from(report[key].png.split(',')[1], 'base64'));
    delete report[key].png;
  }
  report.pageErrors = errors;
} catch (error) {
  report.error = error.stack || String(error);
} finally {
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
// Fails on: load error, page errors, the repair flipping faces, or faces visible only when drawn from both sides.
if (report.error || report.pageErrors?.length || report.windingRepair?.flipped || !(report.culling?.mean < 0.01)) {
  console.error('FAIL ' + ID); process.exit(1);
}
console.log('PASS ' + ID);
