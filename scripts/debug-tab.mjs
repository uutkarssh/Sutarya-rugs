import { chromium } from "playwright";

const BASE = "http://localhost:3000";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", {
  offline: false,
  downloadThroughput: (1.5 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
  latency: 300,
});

await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(2500);

const t0 = Date.now();
await page.locator(`nav[aria-label="Bottom navigation"] a[href="/cart"]`).tap();
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(500);
  const info = await page
    .evaluate(() => ({
      url: window.location.pathname,
      hasMain: Boolean(document.querySelector("main")),
      h1: document.querySelector("main h1")?.textContent ?? null,
      textLen: document.querySelector("main")?.textContent?.trim().length ?? 0,
      nav: Boolean(document.querySelector('nav[aria-label="Bottom navigation"]')),
    }))
    .catch((e) => ({ error: e.message.slice(0, 80) }));
  console.log(`${Date.now() - t0}ms`, JSON.stringify(info));
  if (!info.error && info.hasMain && (info.h1 || info.textLen > 80)) break;
}
await browser.close();
