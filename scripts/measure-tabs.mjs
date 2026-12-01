/**
 * Bottom-nav tab switch timing (Fix request 2, Section 5).
 * Measures tap → content-visible per tab under throttled mobile conditions
 * (CPU 4x, Slow 4G) against a running production server, repeat visits.
 *
 * Usage: node scripts/measure-tabs.mjs http://localhost:3000 [out.json]
 */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = process.argv[3];
const TABS = [
  { label: "Home", href: "/" },
  { label: "Cart", href: "/cart" },
  { label: "Search", href: "/search" },
  { label: "Account", href: "/account" },
];
const RUNS = 3;

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  // Throttled mobile: 4x CPU slowdown + Slow 4G network.
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    downloadThroughput: (1.5 * 1024 * 1024) / 8, // 1.5 Mbps
    uploadThroughput: (750 * 1024) / 8,
    latency: 300, // ~300 ms RTT
  });

  const results = {};

  for (const tab of TABS) {
    const times = [];
    const errors = [];
    for (let run = 0; run < RUNS; run++) {
      // Start from the home tab (a realistic tab dance). "load" + settle:
      // networkidle is unreachable under throttle (Link prefetches keep the
      // network busy) — the settle window covers React hydration.
      await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
      await page.locator('nav[aria-label="Bottom navigation"]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(3000);

      const link = page.locator(`nav[aria-label="Bottom navigation"] a[href="${tab.href}"]`);
      if ((await link.count()) === 0) {
        times.push(null);
        continue;
      }

      const t0 = Date.now();
      let ok = true;
      let reason = "";
      try {
        await link.tap({ timeout: 8000 });
      } catch (e) {
        ok = false;
        reason = "tap: " + e.message.split("\n")[0].slice(0, 60);
      }
      if (ok) {
        try {
          await page.waitForFunction(
            (href) => {
              const target = new URL(href, window.location.origin).pathname;
              const p = window.location.pathname;
              if (p !== target && !(target === "/account" && p === "/login")) return false;
              // Storefront pages render inside <main>; auth pages (the
              // /account → /login guest redirect) use their own layout.
              const root = document.querySelector("main") ?? document.body;
              if (!root) return false;
              const hasContent =
                root.querySelector("h1, h2") !== null ||
                root.querySelector("form, input") !== null ||
                (root.textContent ? root.textContent.trim().length > 80 : false);
              return hasContent;
            },
            tab.href,
            { timeout: 20000, polling: 50 },
          );
        } catch (e) {
          ok = false;
          reason = "wait: " + e.message.split("\n")[0].slice(0, 60);
        }
      }
      times.push(ok ? Date.now() - t0 : null);
      errors.push(reason);
    }
    results[tab.label] = times;
    console.log(`${tab.label.padEnd(8)} ${times.map((t) => (t == null ? "TIMEOUT" : `${t}ms`)).join("  ")}`);
    const errs = errors.filter(Boolean);
    if (errs.length > 0) console.log(`         errors: ${[...new Set(errs)].join(" | ")}`);
  }

  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ base: BASE, results }, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error("MEASUREMENT FAILED:", e?.message ?? e);
  process.exit(1);
});
