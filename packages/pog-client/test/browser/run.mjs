// Runs POG on the real engines in Chromium. Needs Playwright with a Chromium:
//   npm i --no-save playwright && npx playwright install chromium
// Usage: node test/browser/run.mjs [case ...] [--shots <dir>]
import { build } from "esbuild";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2);
const at = args.indexOf("--shots");
const shots = at >= 0 ? resolve(args.splice(at, 2)[1]) : null;

const CASES = {
  "three-187": { entry: "three187.ts" },
  "three-150": { entry: "three150.ts" },
  "three-webgpu": { entry: "threeWebGPU.ts" },
  "phaser-4": { entry: "phaser4.ts" },
  "phaser-4-canvas": { entry: "phaser4.ts", query: "?canvas" },
  // `phaser` inside POG must be the same Phaser as the game's.
  "phaser-3": { entry: "phaser3.ts", alias: { phaser: "phaser3" } },
  "hook-phaser-4": { entry: "hookPhaser4.ts" },
  "hook-phaser-3": { entry: "hookPhaser3.ts", alias: { phaser: "phaser3" } },
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;

async function runCase(name) {
  const { entry, alias, query = "" } = CASES[name];
  const { outputFiles } = await build({
    entryPoints: [join(here, entry)], bundle: true, write: false, format: "iife", target: "es2022", alias, logLevel: "error",
  });
  const page = await browser.newPage({ viewport: { width: 1040, height: 640 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://pog.test/**", (r) => r.fulfill({
    contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#05080d'></body>",
  }));
  await page.goto(`http://pog.test/${query}`);
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.waitForFunction("window.done", null, { timeout: 45000 }).catch((e) => errors.push(e.message));
  // A click through the real mouse, held longer than one overlay redraw.
  const row = page.locator('.pog-row[data-key="renderer"], .pog-row[data-key="World"]').first();
  await row.click({ delay: 350, timeout: 5000 }).catch((e) => errors.push(e.message));
  const title = await page.locator(".pog-detail h4").first().textContent({ timeout: 2000 }).catch(() => null);
  if (!title || title === "World" === (name.startsWith("three"))) errors.push(`slow click selected ${title}`);
  if (shots) {
    await page.screenshot({ path: join(shots, `${name}-scenes.png`) });
    await page.locator('[data-tab="culling"]').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(shots, `${name}-culling.png`) });
  }
  await page.evaluate("window.finish?.()").catch((e) => errors.push(e.message));
  const checks = (await page.evaluate("window.done")) ?? [];
  await page.close();

  const bad = checks.filter((c) => !c.ok);
  if (process.env.POG_VERBOSE) for (const c of checks) console.log(name, c.name, c.got ?? "");
  console.log(`${bad.length || errors.length ? "FAIL" : "ok  "} ${name}: ${checks.length - bad.length}/${checks.length} checks`);
  for (const c of bad) console.log(`       ${c.name}: ${typeof c.got === "string" ? c.got : JSON.stringify(c.got)}`);
  for (const e of errors) console.log(`       error: ${e}`);
  if (bad.length || errors.length || checks.length === 0) failed++;
}

await Promise.all((args.length ? args : Object.keys(CASES)).map(runCase));
await browser.close();
process.exit(failed ? 1 : 0);
