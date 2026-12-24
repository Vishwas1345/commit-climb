// Looks at the mountain: a picture of every stop, console errors and frame times.
// Usage: node scripts/shoot-mountain.mjs [--year quiet|zero|spiky] [--size wide|phone] [--stops 0,2] [--still] [--url http://localhost:3101]
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const { values: args } = parseArgs({
  options: {
    year: { type: "string", default: "sample" },
    size: { type: "string", default: "both" },
    stops: { type: "string" },
    still: { type: "boolean", default: false },
    uncapped: { type: "boolean", default: false }, // frame times without waiting for the display
    url: { type: "string", default: "http://localhost:3101" },
  },
});
const SIZES = {
  wide: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const out = "shots/mountain";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", ...(args.uncapped ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : [])],
});
try {
  for (const [name, options] of Object.entries(SIZES)) {
    if (args.size !== "both" && args.size !== name) continue;
    const page = await browser.newPage(options);
    const problems = new Set();
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.add(m.text().slice(0, 600)));
    page.on("pageerror", (e) => problems.add(String(e).slice(0, 600)));
    await page.goto(`${args.url}/lab?year=${args.year}${args.still ? "&still=1" : ""}`, { waitUntil: "load" });
    const label = args.year === "sample" ? "" : `-${args.year}`;

    if (args.still) {
      for (const id of await page.$$eval("[id^=still-]", (all) => all.map((el) => el.id))) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded();
        await page.locator(`#${id}`).screenshot({ path: `${out}/${id}${label}-${name}.png` });
      }
    } else {
      await page.waitForSelector("body[data-ready]", { timeout: 40000 });
      await page.waitForTimeout(3600);
      const count = args.year === "quiet" || args.year === "zero" ? 3 : 6;
      const wanted = args.stops ? args.stops.split(",").map(Number) : [...Array(count).keys()];
      const goTo = (progress) =>
        page.evaluate((p) => window.scrollTo(0, p * (document.documentElement.scrollHeight - window.innerHeight)), progress);
      for (const stop of wanted) {
        await goTo(stop / (count - 1));
        await page.waitForTimeout(1900);
        await page.screenshot({ path: `${out}/${name}${label}-${stop}.png` });
      }
      // Frame times while the whole story scrolls past in six seconds.
      const frames = await page.evaluate(async () => {
        const end = document.documentElement.scrollHeight - window.innerHeight;
        const gaps = [];
        const from = performance.now();
        let last = from;
        while (last - from < 6000) {
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          gaps.push(now - last);
          last = now;
          window.scrollTo(0, ((now - from) / 6000) * end);
        }
        gaps.sort((a, b) => a - b);
        const at = (q) => gaps[Math.floor(gaps.length * q)].toFixed(1);
        return { frames: gaps.length, median: at(0.5), p95: at(0.95), worst: gaps.at(-1).toFixed(1) };
      });
      const gpu = await page.evaluate(() => {
        const gl = document.createElement("canvas").getContext("webgl2");
        const info = gl?.getExtension("WEBGL_debug_renderer_info");
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
      });
      console.log(name, args.year, "ms per frame", frames, gpu);
    }
    console.log(name, "console:", problems.size ? [...problems].join("\n---\n") : "clean");
    await page.close();
  }
} finally {
  await browser.close();
}
