import { chromium } from "playwright";

const url = "https://desdesyo.github.io/WorldForge-Modeler/engine/v2/worldforge-stool-test.html?smoke=" + Date.now();
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  if (!response?.ok()) throw new Error("Published stool page returned HTTP " + response?.status());
  await page.waitForFunction(() => window.__WORLDFORGE_STOOL_TEST__?.status === "authored-awaiting-visual-review", null, { timeout: 90000 });
  const evidence = await page.evaluate(() => ({
    test: window.__WORLDFORGE_STOOL_TEST__ || null,
    status: document.getElementById("status")?.textContent || "",
    state: document.getElementById("status")?.dataset.state || ""
  }));
  if (evidence.state !== "ready") throw new Error("Published page did not reach ready state: " + JSON.stringify(evidence));
  if (evidence.test?.meshCount !== 9 || evidence.test?.geometryAudit !== true || evidence.test?.saveConfirmed !== true) {
    throw new Error("Published stool evidence is incomplete: " + JSON.stringify(evidence));
  }
  const modeler = page.frameLocator("#modeler");
  const spin = modeler.locator("#spinModelBtn");
  await spin.waitFor({ state: "visible", timeout: 15000 });
  await spin.click();
  await page.waitForFunction(() => {
    const frame = document.getElementById("modeler");
    return frame?.contentWindow?.document?.getElementById("spinModelBtn")?.getAttribute("aria-pressed") === "true";
  }, null, { timeout: 10000 });
  await spin.click();
  if (pageErrors.length) throw new Error("Published stool page raised browser errors: " + pageErrors.join("; "));
  console.log(JSON.stringify({ status: "passed", url, evidence, autoRotationToggle: "passed", pageErrors }, null, 2));
} finally {
  await browser.close();
}
