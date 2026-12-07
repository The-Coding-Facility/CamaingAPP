import { defineConfig } from "tsup";

/** Bundles the server and CLI into self-contained ESM files (no node_modules needed on the server). */
export default defineConfig({
  entry: { server: "src/main.ts", cli: "src/cli.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  splitting: false,
  noExternal: [/.*/],
  external: ["bufferutil", "utf-8-validate"],
  // Keep "node:" imports verbatim — node:sqlite only exists with the prefix.
  removeNodeProtocol: false,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
