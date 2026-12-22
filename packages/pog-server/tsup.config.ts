import { defineConfig } from "tsup";

const shared = { sourcemap: true, target: "node18", outDir: "dist" } as const;

export default defineConfig([
  { ...shared, entry: ["src/index.ts"], format: ["esm", "cjs"], dts: true },
  // Loaded with --import, which takes ES modules. It shares nothing with index at run time.
  { ...shared, entry: ["src/register.ts"], format: ["esm"], target: "node20" },
]);
