import { defineConfig } from "@playwright/test";

/**
 * Smoke tests in a real Chrome. Run with `npm run e2e` (builds client and server first).
 * local.spec.ts runs against `vite preview` (Test mode); remote.spec.ts starts its own server.
 */
export default defineConfig({
  testDir: ".",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
    cwd: "../apps/client",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
