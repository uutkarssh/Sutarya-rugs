import { chromium } from "playwright";
const BASE = "http://localhost:3000";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, downloadThroughput: (1.5*1024*1024)/8, uploadThroughput: (750*1024)/8, latency: 300 });
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const t0 = Date.now();
await page.locator('nav[aria-label="Bottom navigation"] a[href="/cart"]').tap();
try {
  await page.waitForFunction(
    (href) => {
      const target = new URL(href, window.location.origin).pathname;
      const p = window.location.pathname;
      if (p !== target && !(target === "/account" && p === "/login")) return false;
      const main = document.querySelector("main");
      if (!main) return false;
      return main.querySelector("h1") !== null || main.querySelector("form, input") !== null || (main.textContent ? main.textContent.trim().length > 80 : false);
    },
    "/cart",
    { timeout: 20000, polling: 50 },
  );
  console.log("waitForFunction OK in", Date.now() - t0, "ms");
} catch (e) {
  console.log("waitForFunction FAILED after", Date.now() - t0, "ms:", e.message.slice(0, 120));
}
await browser.close();
