import { defineConfig } from "tsup";

// Main and preload as CommonJS (sandboxed preloads must be CJS); workspace code is bundled in.
export default defineConfig({
  entry: { main: "src/main.ts", preload: "src/preload.ts" },
  format: ["cjs"],
  outExtension: () => ({ js: ".cjs" }),
  platform: "node",
  target: "node22",
  outDir: "dist-electron",
  clean: true,
  external: ["electron"],
  noExternal: [/^@warforge\//, "zod"],
});
