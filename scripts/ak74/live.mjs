// Opens the published AK-74 link in a phone-sized browser and fails if the model is not there.
import { chromium } from 'playwright';
const url = 'https://desdesyo.github.io/WorldForge-Modeler/engine/v2/worldforge-reference.html?view=picker&wfui=1.0&project=ak74-classic-01';
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (response.status() !== 200) throw new Error('HTTP ' + response.status());
  await page.waitForFunction(() => window.__WORLDFORGE_WORKSPACE__?.activeModel?.id === 'shared:ak74-classic-01' && window.__WORLDFORGE_WORKSPACE__.activeModel.meshCount >= 84, null, { timeout: 120000 });
  const surface = await page.evaluate(async () => {
    const { inspectMaterialQuality } = await import('./worldforge-quality-gate.mjs');
    const root = window.__WORLDFORGE_REFERENCE__?.activeModelRoot;
    const meshes = root?.getChildMeshes?.(false)?.filter(mesh => mesh && !mesh.isDisposed?.() && (mesh.getTotalVertices?.() || 0) > 0) || [];
    const materials = inspectMaterialQuality(meshes, { environmentReady: true });
    return {
      meshCount: meshes.length,
      repair: root?.metadata?.worldForgeGeometryRepair || null,
      transparentMaterials: materials.details.filter(item => item.transparent && !item.intentional).map(item => item.name),
      materialStates: [...new Set(meshes.flatMap(mesh => mesh.material ? (mesh.material.subMaterials || [mesh.material]).filter(Boolean) : []))]
        .map(material => ({ name: material.name, alpha: material.alpha, transparencyMode: material.transparencyMode, backFaceCulling: material.backFaceCulling, forceDepthWrite: material.forceDepthWrite }))
    };
  });
  if (surface.meshCount < 84) throw new Error('Expected at least 84 renderable AK-74 meshes, got ' + surface.meshCount);
  if (surface.transparentMaterials.length) throw new Error('AK-74 still has transparent materials: ' + surface.transparentMaterials.join(', '));
  if (surface.materialStates.some(m => m.alpha !== 1 || m.transparencyMode !== 0 || m.backFaceCulling !== true || m.forceDepthWrite !== true))
    throw new Error('AK-74 material surface guard did not preserve opaque/culling/depth-write state: ' + JSON.stringify(surface.materialStates));
  if (errors.length) throw new Error(errors.join('; '));
  await page.locator('#view').screenshot({ path: '/tmp/ak74-live.png' });
  console.log('PASS', JSON.stringify({ model: await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel), surface }));
} finally { await browser.close(); }
