import { chromium } from "playwright";
const BASE = "http://localhost:3000";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, downloadThroughput: (1.5*1024*1024)/8, uploadThroughput: (750*1024)/8, latency: 300 });
page.on("console", (m) => { if (m.type() === "error") console.log("  [console]", m.text().slice(0, 100)); });
for (let round = 0; round < 2; round++) {
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const t0 = Date.now();
  await page.locator('nav[aria-label="Bottom navigation"] a[href="/search"]').tap({ timeout: 8000 }).catch((e) => console.log("TAP FAIL:", e.message.split("\n")[0]));
  let done = false;
  for (let i = 0; i < 50 && !done; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => ({
      url: window.location.pathname,
      hasMain: Boolean(document.querySelector("main")),
      h1: document.querySelector("h1")?.textContent ?? null,
    })).catch((e) => ({ error: e.message.slice(0, 60) }));
    if (i % 5 === 0 || info.url !== "/" || info.h1) console.log(`  r${round} ${Date.now() - t0}ms`, JSON.stringify(info));
    if (!info.error && info.h1) done = true;
  }
  console.log(`round ${round}: ${done ? "OK " + (Date.now() - t0) + "ms" : "NO CONTENT after 20s"}`);
}
await browser.close();
