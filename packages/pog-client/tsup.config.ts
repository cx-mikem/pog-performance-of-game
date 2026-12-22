import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/three.ts", "src/phaser.ts", "src/hook.ts", "src/hook-off.ts"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2020",
  outDir: "dist",
  external: ["phaser"],
  treeshake: true,
});
