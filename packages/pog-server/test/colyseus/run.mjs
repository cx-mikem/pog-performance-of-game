// Runs POG-server inside real Colyseus servers, with each version's own SDK as the client.
// Usage: node test/colyseus/run.mjs [0.16 0.17 0.18]     (build first: npm run build)
// The first run installs each version under node_modules/.cache.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cache = resolve(here, "../../../../node_modules/.cache/pog-colyseus");
const SDK = { "0.16": "colyseus.js", "0.17": "@colyseus/sdk", "0.18": "@colyseus/sdk" };
const versions = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SDK);

const run = (cmd, args, opts) => new Promise((done) => {
  let out = "";
  const child = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => done({ code, out }));
});

const results = await Promise.all(versions.map(async (version, i) => {
  const dir = join(cache, version);
  if (!existsSync(join(dir, "node_modules/@colyseus/core"))) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), '{ "private": true }');
    const packages = ["express@4", ...["@colyseus/core", "@colyseus/ws-transport", SDK[version]].map((p) => `${p}@${version}`)];
    const { code, out } = await run("npm", ["i", "--no-audit", "--no-fund", "--legacy-peer-deps", ...packages], { cwd: dir });
    if (code !== 0) return { version, code, out };
  }
  const port = 27310 + i * 3;
  const register = ["--import", join(here, "../../dist/register.js")];
  const start = (script, args, at, env) =>
    run(process.execPath, [...args, join(here, script), dir, SDK[version], String(at)], { cwd: dir, env: { ...process.env, ...env } });
  const runs = await Promise.all([
    start("case.mjs", [], port),
    start("registered.mjs", register, port + 1, { NODE_ENV: "" }),
    start("registered.mjs", register, port + 2, { NODE_ENV: "production" }),
  ]);
  return { version, code: Math.max(...runs.map((r) => r.code ?? 1)), out: runs.map((r) => r.out).join("") };
}));

for (const { version, code, out } of results) {
  console.log(`${code === 0 ? "ok  " : "FAIL"} colyseus ${version}`);
  console.log(out.split("\n").filter((l) => /^(ok|FAIL|note) /.test(l) || code !== 0).map((l) => `     ${l}`).join("\n"));
}
process.exit(results.some((r) => r.code !== 0) ? 1 : 0);
