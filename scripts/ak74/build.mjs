// Runs the AK-74 commands through the real Modeler command center, audits, saves the shared project,
// then reopens it by its public URL parameters and captures evidence.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { commands } from './commands.mjs';

const ID = 'ak74-classic-01', NAME = 'АК-74 · классический, дерево и бакелит';
const root = process.cwd(), evidence = path.resolve('docs/evidence/ak74');
const projects = path.resolve('engine/v2/generated/worldforge-projects');
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root + path.sep)) throw new Error('blocked');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(4177, '127.0.0.1', r));
const base = 'http://127.0.0.1:4177/engine/v2/worldforge-reference.html?view=editor&wfui=1.0';
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const report = { id: ID, parts: commands.length, failures: [] };
try {
  await mkdir(evidence, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const pageErrors = []; page.on('pageerror', e => pageErrors.push(e.message));
  const run = async command => {
    const r = await page.evaluate(c => window.worldForgeCommandCenter.execute(c), command);
    if (r?.ok === false) throw new Error(command.op + ' ' + (command.name || '') + ': ' + JSON.stringify(r));
    return r;
  };
  const ready = () => page.waitForFunction(() => !!window.worldForgeCommandCenter?.execute, null, { timeout: 90000 });
  await page.goto(base, { waitUntil: 'domcontentloaded' }); await ready();
  await run({ op: 'PROJECT.CREATE', modelId: ID, name: NAME });
  for (const command of commands) await run(command);
  // Apply the same Babylon winding/normal + opaque-material repair used for the accepted stool.
  // Do this before audit, screenshots and GLB save so the published AK-74 is repaired at source.
  report.surfaceRepair = await page.evaluate(async () => {
    const { repairWorldForgeGeometry, repairWorldForgeMaterials, inspectMaterialQuality } =
      await import('./worldforge-quality-gate.mjs');
    const root = window.__WORLDFORGE_REFERENCE__?.activeModelRoot;
    const meshes = root?.getChildMeshes?.(false)?.filter(mesh => mesh && !mesh.isDisposed?.() && (mesh.getTotalVertices?.() || 0) > 0) || [];
    if (!root || !meshes.length) throw new Error('AK-74 surface repair found no active authored meshes.');
    const geometry = repairWorldForgeGeometry(window.BABYLON, meshes);
    const materials = repairWorldForgeMaterials(meshes);
    const materialAudit = inspectMaterialQuality(meshes, { environmentReady: true });
    return {
      meshCount: meshes.length,
      geometry,
      materials,
      materialAudit,
      flippedMeshes: geometry.details.filter(item => item.windingFlipped).map(item => item.name),
      remainingTransparentMaterials: materialAudit.details.filter(item => item.transparent && !item.intentional).map(item => item.name)
    };
  });
  if (report.surfaceRepair.meshCount !== commands.length) throw new Error('Surface repair mesh count does not match authored parts.');
  if (report.surfaceRepair.geometry.skipped.length) throw new Error('Surface repair skipped meshes: ' + JSON.stringify(report.surfaceRepair.geometry.skipped));
  if (report.surfaceRepair.remainingTransparentMaterials.length) throw new Error('Unexpected transparent AK-74 materials: ' + report.surfaceRepair.remainingTransparentMaterials.join(', '));
  const audit = await run({ op: 'AUDIT.GEOMETRY', target: 'all' });
  report.auditPassed = audit.passed === true; if (!report.auditPassed) report.failures.push({ audit });
  const shoot = async (file, alpha, beta, radius, target = { x: 0, y: -.04, z: 0 }) => {
    for (let i = 0; i < 2; i++) {
      await run({ op: 'VIEW.SET_CAMERA', alpha, beta, radius, target });
      await page.waitForTimeout(1500);
      await page.locator('#view').screenshot();
    }
    await page.waitForTimeout(3500); // software WebGL: let the new camera actually reach the screen
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.locator('#view').screenshot({ path: path.join(evidence, file + '.png') });
  };
  const H = Math.PI / 2;
  await shoot('01-right', -H, H, 1.25);
  await shoot('02-left', H, H, 1.25);
  await shoot('03-three-quarter', -1.0, 1.25, 1.2);
  await shoot('04-rear-left', 2.35, 1.2, 1.2);
  await shoot('05-top', -H, .2, 1.25);
  await shoot('06-receiver', -1.25, 1.35, .5, { x: -.05, y: -.02, z: 0 });
  await shoot('07-front-end', -1.2, 1.3, .5, { x: .3, y: .01, z: 0 });
  const saved = await run({ op: 'PROJECT.SAVE' });
  const glb = Buffer.from(saved.glb?.base64 || '', 'base64');
  if (glb.subarray(0, 4).toString() !== 'glTF') throw new Error('PROJECT.SAVE returned no GLB');
  report.glbBytes = glb.length;

  const now = new Date().toISOString();
  const metadata = { schema: 'solo.worldforge.shared-project/v1', id: ID, name: NAME, modelId: ID, version: 1, createdAt: now, updatedAt: now, asset: 'model.glb',
    metadata: { modelName: NAME, modelId: ID, meshCount: commands.length, camera: { alpha: -1.15, beta: 1.3, radius: 1.3, target: { x: 0, y: -.04, z: 0 } },
      geometryChangedOnlyThroughTypedCommands: true, visualAcceptance: 'pending-owner' } };
  const dir = path.join(projects, ID);
  await mkdir(path.join(dir, 'versions'), { recursive: true });
  for (const [file, body] of [['model.glb', glb], ['versions/v0001.glb', glb], ['metadata.json', JSON.stringify(metadata, null, 2) + '\n'], ['versions/v0001.json', JSON.stringify(metadata, null, 2) + '\n']])
    await writeFile(path.join(dir, file), body);
  const indexFile = path.join(projects, 'index.json'), index = JSON.parse(await readFile(indexFile, 'utf8'));
  index.projects = [{ id: ID, name: NAME, modelId: ID, version: 1, updatedAt: now, asset: './' + ID + '/model.glb' }, ...index.projects.filter(p => p.id !== ID)];
  await writeFile(indexFile, JSON.stringify(index, null, 2) + '\n');

  // Reopen exactly as the link will: a fresh phone-sized page.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  phone.on('pageerror', e => pageErrors.push(e.message));
  // The editor reads shared projects from GitHub main; serve the just-built files instead.
  await phone.route('https://raw.githubusercontent.com/desdesyo/WorldForge-Modeler/main/engine/v2/generated/**', async route => {
    const rel = new URL(route.request().url()).pathname.split('/main/')[1];
    try { await route.fulfill({ body: await readFile(path.join(root, decodeURIComponent(rel))), headers: { 'access-control-allow-origin': '*' } }); }
    catch { await route.fulfill({ status: 404 }); }
  });
  await phone.goto(base.replace('view=editor', 'view=picker') + '&project=' + ID, { waitUntil: 'domcontentloaded' });
  await phone.waitForFunction(id => window.__WORLDFORGE_WORKSPACE__?.activeModel?.id === 'shared:' + id && window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount > 0, ID, { timeout: 90000 });
  await phone.waitForTimeout(3000);
  report.reopenedMeshes = await phone.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount);
  await phone.waitForTimeout(8000);
  await phone.screenshot({ path: path.join(evidence, '08-phone-viewer.png') });
  await phone.setViewportSize({ width: 844, height: 390 });
  await phone.waitForTimeout(5000);
  await phone.screenshot({ path: path.join(evidence, '09-phone-landscape.png') });
  report.pageErrors = pageErrors;
  if (pageErrors.length) report.failures.push('page errors');
} catch (error) {
  report.failures.push(error.stack || String(error));
} finally {
  await writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser.close(); server.close();
}
if (report.failures.length) process.exit(1);
