import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startServer } from "../src/start.js";
import { REPO_MODES } from "./helpers.js";

describe("startServer", () => {
  it("creates a missing data folder and serves /health", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wf-start-"));
    const data = join(dir, "not", "yet", "there");
    const cfg = join(dir, "config.yaml");
    writeFileSync(cfg, `server:\n  host: 127.0.0.1\n  port: 0\npaths:\n  data: ${data}\n  modes: ${REPO_MODES}\n`);
    const srv = await startServer(["--config", cfg]);
    try {
      expect(existsSync(join(data, "warforge.db"))).toBe(true);
      const res = await fetch(`http://127.0.0.1:${srv.port}/api/v1/health`);
      expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
    } finally {
      await srv.close();
    }
  });
});
