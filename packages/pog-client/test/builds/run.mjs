// Installs POG from its own package, as a Three.js game without Phaser would, and checks what each bundler makes of it:
// nothing of POG in a production build, all of it in development. Usage: npm run build && node test/builds/run.mjs
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const dir = join(root, "node_modules/.cache/pog-builds");
const npm = (args, cwd) => execFileSync("npm", args, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();
mkdirSync(join(dir, "src"), { recursive: true });
if (!existsSync(join(dir, "node_modules/webpack"))) {
  writeFileSync(join(dir, "package.json"), '{ "private": true, "type": "module" }');
  npm(["i", "--no-audit", "--no-fund", "vite@7", "webpack@5", "esbuild@0.25", "three@0.187"], dir);
}
// Unpacked by hand: npm would keep an older copy of the same version.
const pkg = join(dir, "node_modules/performance-of-game");
rmSync(pkg, { recursive: true, force: true });
mkdirSync(pkg, { recursive: true });
// `prepare` builds first and prints its own lines before the JSON.
const packed = npm(["pack", "--json", "--pack-destination", dir], root);
const tarball = JSON.parse(packed.slice(packed.lastIndexOf("\n[\n") + 1))[0].filename;
execFileSync("tar", ["xzf", join(dir, tarball), "-C", pkg, "--strip-components=1"]);

const game = (hook) => `
import * as THREE from "three";
${hook ? 'import { pog } from "performance-of-game/hook";' : ""}
const room = { send() {}, onMessage() { return () => {}; }, onLeave: Object.assign(() => {}, { remove() {} }) };
${hook ? "pog.room(room);" : ""}
const renderer = new THREE.WebGLRenderer();
document.body.append(renderer.domElement);
${hook ? 'pog.renderer(renderer, { title: "BUILD TEST" });\npog.ready((p) => p.track("only-in-dev", 1));' : ""}
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
scene.name = "World";
scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
camera.position.z = 5;
renderer.setAnimationLoop(() => renderer.render(scene, camera));
window.game = room;
`;
writeFileSync(join(dir, "src/with.js"), game(true));
writeFileSync(join(dir, "src/without.js"), game(false));
const page = (entry) => `<!doctype html><body><script type="module" src="/src/${entry}.js"></script></body>`;
writeFileSync(join(dir, "index.html"), page("with"));
writeFileSync(join(dir, "without.html"), page("without"));

const load = (name) => import(pathToFileURL(createRequire(join(dir, "x.js")).resolve(name)).href);
const [vite, webpack, esbuild] = await Promise.all([
  import(pathToFileURL(join(dir, "node_modules/vite/dist/node/index.js")).href),
  load("webpack").then((m) => m.default), load("esbuild"),
]);

let failed = 0;
const check = (name, ok, got = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${got === "" ? "" : `: ${got}`}`);
};
const jsIn = (out) => readdirSync(out, { recursive: true }).filter((f) => /\.js$/.test(f)).map((f) => readFileSync(join(out, f), "utf8")).join("\n");

const bundlers = {
  vite: async (entry, out, alias = {}) => {
    await vite.build({ root: dir, resolve: { alias }, logLevel: "error", configFile: false,
      build: { outDir: out, emptyOutDir: true, rollupOptions: { input: join(dir, entry === "with" ? "index.html" : "without.html") } } });
    return jsIn(out);
  },
  webpack: async (entry, out, mode = "production") => {
    await new Promise((done, fail) => webpack({ mode, devtool: false, context: dir, entry: `./src/${entry}.js`, output: { path: out }, performance: false },
      (e, stats) => (e || stats.hasErrors() ? fail(e ?? new Error(stats.toString("errors-only"))) : done())));
    return jsIn(out);
  },
  esbuild: async (entry, _out, conditions = []) => (await esbuild.build({
    entryPoints: [join(dir, `src/${entry}.js`)], bundle: true, minify: true, write: false, format: "esm", conditions,
  })).outputFiles[0].text,
};
/** Text only POG has. Its names in the game's own code (`only-in-dev`) are counted by size instead. */
const POG_TEXT = /pog-overlay|pog-root|pog:server|drawCallsWorst|frameMsWorst/;
/** What the empty functions and the game's own calls to them may cost. */
const MAX_LEFT = 250;

await Promise.all(Object.entries(bundlers).map(async ([name, build]) => {
  const [withPog, without] = await Promise.all(["with", "without"].map((entry) => build(entry, join(dir, `out/${name}-${entry}`))));
  check(`${name}, production: no POG code`, !POG_TEXT.test(withPog));
  const left = withPog.length - without.length;
  check(`${name}, production: characters left behind`, left <= MAX_LEFT, left);
}));
check("webpack, development: POG is in", POG_TEXT.test(await bundlers.webpack("with", join(dir, "out/webpack-dev"), "development")));
check("esbuild, with --conditions=development: POG is in", POG_TEXT.test(await bundlers.esbuild("with", "", ["development"])));

check("vite, production with the documented alias: POG is in", POG_TEXT.test(
  await bundlers.vite("with", join(dir, "out/vite-on"), { "performance-of-game/hook": "performance-of-game/hook/on" })));

// Vite's dev server, in a browser: the flag, and that it outlives a page that drops it.
const { chromium } = createRequire(import.meta.url)("playwright");
// Its own process, as `npm run dev` is: the build above has set NODE_ENV=production in this one.
const { NODE_ENV: _, ...env } = process.env;
const server = spawn(process.execPath, [join(dir, "node_modules/vite/bin/vite.js"), "--port", "27500", "--strictPort", "--force"], { cwd: dir, env });
await new Promise((up, fail) => {
  server.stdout.on("data", (d) => { if (String(d).includes("27500")) up(); });
  server.on("exit", () => fail(new Error("vite did not start")));
});
server.removeAllListeners("exit");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const tab = await browser.newPage();
tab.setDefaultTimeout(5000);
const errors = [];
tab.on("pageerror", (e) => errors.push(e.message));
const open = async (query) => {
  await tab.goto(`http://localhost:27500/${query}`);
  await tab.waitForFunction("window.game", null, { timeout: 20000 });
  return tab.locator(".pog-root").count();
};
check("vite dev: closed without the flag", await open("") === 0);
await tab.keyboard.press("`");
check("vite dev: the key opens it", await tab.locator(".pog-root").count() === 1);
check("vite dev: ?pog_on=1 opens it", await open("?pog_on=1") === 1);
await tab.locator('.pog-row[data-key="World"]').waitFor({ timeout: 5000 }).then(() => check("vite dev: the game's scene is there", true), () => check("vite dev: the game's scene is there", false));
check("vite dev: options arrive", await tab.locator(".pog-title").textContent() === "BUILD TEST");
await tab.locator('[data-tab="global"]').click();
check("vite dev: pog.ready() ran", await tab.locator('[data-key="only-in-dev"]').count() === 1);
check("vite dev: it stays on without the flag", await open("") === 1);
check("vite dev: ?pog_on=0 turns it off", await open("?pog_on=0") === 0 && await open("") === 0);
check("vite dev: no errors in the page", errors.length === 0, errors.join("; "));
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
