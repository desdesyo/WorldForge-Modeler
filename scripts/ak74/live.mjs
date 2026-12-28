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
  if (errors.length) throw new Error(errors.join('; '));
  console.log('PASS', await page.evaluate(() => window.__WORLDFORGE_WORKSPACE__.activeModel));
} finally { await browser.close(); }
