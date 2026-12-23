// Takes pictures of every page state for a visual check. Needs Chrome and a dev server:
//   node scripts/shoot-story.mjs [base url] [only shots whose name contains this]
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3102";
const only = process.argv[3] ?? "";
const out = "shots/story";
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const PAGES = { "not-found": "sample-not-found", "opted-out": "sample-opted-out", "no-activity": "sample-no-activity", "github-busy": "sample-github-busy", failed: "sample-failed", "bad-name": "not--a--name" };

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal"] });
const problems = [];

for (const [size, viewport] of Object.entries(SIZES)) {
  const open = async (options = {}) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: size === "phone" ? 2 : 1, ...options });
    const page = await context.newPage();
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(`${size} ${page.url()}: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${size} ${page.url()}: ${e.message}`));
    return page;
  };
  const shoot = async (page, name) => {
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.screenshot({ path: `${out}/${name}-${size}.png` });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) problems.push(`${size} ${name}: ${wide}px of sideways scrolling`);
  };
  const wants = (name) => name.includes(only);

  if (wants("landing")) {
    const page = await open();
    await page.goto(base);
    await page.waitForTimeout(6000);
    await shoot(page, "landing");
    await page.getByLabel("GitHub username").fill("bad--name");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await shoot(page, "landing-problem");
    await page.context().close();
  }
  if (wants("loading")) {
    const page = await open();
    await page.goto(`${base}/sample-loading`);
    for (const ms of [900, 1100, 2500]) {
      await page.waitForTimeout(ms);
      await shoot(page, `loading-${ms}`);
    }
    await page.context().close();
  }
  for (const [mode, options] of [["scene", {}], ["long", {}], ["reduced", { reducedMotion: "reduce" }]]) {
    if (!wants(mode)) continue;
    const page = await open(options);
    await page.goto(`${base}/${mode === "long" ? "sample-long-names" : "sample-climber"}`);
    await page.waitForTimeout(6000);
    for (const id of await page.$$eval(".scene", (all) => all.map((s) => s.id))) {
      await page.evaluate((to) => {
        const scene = document.getElementById(to);
        const spare = Math.max(0, scene.offsetHeight - innerHeight);
        scrollTo({ top: scene.getBoundingClientRect().top + scrollY + spare / 2, behavior: "instant" });
      }, id);
      await page.waitForTimeout(3500);
      await shoot(page, `${mode}-${id}`);
    }
    await page.locator(".finish").evaluate((end) => end.scrollIntoView({ block: "end", behavior: "instant" }));
    await page.waitForTimeout(2500);
    await shoot(page, `${mode}-poster`);
    await page.context().close();
  }
  for (const [name, path] of Object.entries(PAGES)) {
    if (!wants(`error-${name}`)) continue;
    const page = await open();
    await page.goto(`${base}/${path}`);
    await page.waitForTimeout(1200);
    await shoot(page, `error-${name}`);
    await page.context().close();
  }
}

for (const [name, path] of [["poster", "sample-climber/poster"], ["share", "sample-climber/opengraph-image"], ["share-nobody", "sample-opted-out/opengraph-image"]]) {
  if (!name.includes(only)) continue;
  const response = await fetch(`${base}/${path}`);
  if (response.ok) await writeFile(`${out}/${name}.png`, Buffer.from(await response.arrayBuffer()));
  else problems.push(`${name}: ${response.status}`);
}

await browser.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : "No console errors and no sideways scrolling.");
