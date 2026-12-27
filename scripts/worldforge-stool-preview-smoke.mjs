import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";

const url = "https://desdesyo.github.io/WorldForge-Modeler/engine/v2/worldforge-stool-test.html?smoke=" + Date.now();
const artifactDir = "artifacts/worldforge-stool-preview-smoke";
await mkdir(artifactDir, { recursive: true });
const digest = buffer => createHash("sha256").update(buffer).digest("hex");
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
  const canvas = modeler.locator("#view");
  const spin = modeler.locator("#spinModelBtn");
  await canvas.waitFor({ state: "visible", timeout: 15000 });
  await spin.waitFor({ state: "visible", timeout: 15000 });
  await page.screenshot({ path: artifactDir + "/stool-desktop.png", fullPage: true });

  // Verify rotation through visible viewport output only; the Modeler command-only policy
  // intentionally blocks direct reads of Babylon scene/camera objects.
  const beforeDrag = await canvas.screenshot();
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error("WorldForge viewport has no measurable bounds.");
  await page.mouse.move(bounds.x + bounds.width * 0.48, bounds.y + bounds.height * 0.48);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.62, bounds.y + bounds.height * 0.54, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const afterDrag = await canvas.screenshot();
  const manualOrbit = { before: digest(beforeDrag), after: digest(afterDrag), passed: digest(beforeDrag) !== digest(afterDrag) };
  if (!manualOrbit.passed) throw new Error("Manual viewport drag produced no visible rotation change.");

  const beforeAuto = await canvas.screenshot();
  await spin.click();
  await page.waitForFunction(() => {
    const frame = document.getElementById("modeler");
    return frame?.contentWindow?.document?.getElementById("spinModelBtn")?.getAttribute("aria-pressed") === "true";
  }, null, { timeout: 10000 });
  await page.waitForTimeout(1200);
  const afterAuto = await canvas.screenshot();
  const automaticRotation = { before: digest(beforeAuto), after: digest(afterAuto), passed: digest(beforeAuto) !== digest(afterAuto) };
  if (!automaticRotation.passed) throw new Error("Automatic rotation produced no visible viewport change.");
  await spin.click();
  await page.waitForFunction(() => {
    const frame = document.getElementById("modeler");
    return frame?.contentWindow?.document?.getElementById("spinModelBtn")?.getAttribute("aria-pressed") === "false";
  }, null, { timeout: 10000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await canvas.waitFor({ state: "visible", timeout: 10000 });
  await spin.waitFor({ state: "visible", timeout: 10000 });
  const statusBounds = await page.locator("#status").boundingBox();
  const spinBounds = await spin.boundingBox();
  if (!statusBounds || !spinBounds) throw new Error("Mobile status/control bounds are unavailable.");
  const statusOverlapsSpin = statusBounds.x < spinBounds.x + spinBounds.width &&
    statusBounds.x + statusBounds.width > spinBounds.x &&
    statusBounds.y < spinBounds.y + spinBounds.height &&
    statusBounds.y + statusBounds.height > spinBounds.y;
  if (statusOverlapsSpin) throw new Error("Mobile status label overlaps the auto-rotation control.");
  await page.screenshot({ path: artifactDir + "/stool-mobile.png", fullPage: true });

  if (pageErrors.length) throw new Error("Published stool page raised browser errors: " + pageErrors.join("; "));
  console.log(JSON.stringify({
    status: "passed",
    url,
    evidence,
    manualViewportOrbit: manualOrbit,
    automaticModelRotation: automaticRotation,
    mobileViewport: "390x844 passed",
    screenshots: [artifactDir + "/stool-desktop.png", artifactDir + "/stool-mobile.png"],
    pageErrors
  }, null, 2));
} finally {
  await browser.close();
}
