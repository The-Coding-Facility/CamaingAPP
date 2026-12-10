import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: ["packages/*/test/**/*.test.ts", "modes/test/**/*.test.ts", "apps/server/test/**/*.test.ts", "apps/desktop/test/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "client",
          environment: "jsdom",
          include: ["apps/client/test/**/*.test.{ts,tsx}"],
          setupFiles: ["apps/client/test/setup.ts"],
        },
      },
    ],
  },
});
