import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compareVersions, loadMode } from "../src/index.js";

const ROOT = join(import.meta.dirname, "../../../modes");
const read = (dir: string) => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));

describe("archived mode versions (0.12.0)", () => {
  it("compares versions part by part", () => {
    expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
    expect(compareVersions("0.1.0", "0.1.0")).toBe(0);
    expect(compareVersions("0.0.9", "0.1.0")).toBeLessThan(0);
  });

  it("every shipped versions/<version>/ folder loads, holds that version of its mode and is older than the newest", () => {
    for (const mode of readdirSync(ROOT).filter((d) => existsSync(join(ROOT, d, "mode.yaml")))) {
      const latest = loadMode(read(join(ROOT, mode)));
      if (!latest.ok) throw new Error(mode);
      const versions = join(ROOT, mode, "versions");
      if (!existsSync(versions)) continue;
      for (const v of readdirSync(versions)) {
        const res = loadMode(read(join(versions, v)));
        if (!res.ok) throw new Error(`${mode}/versions/${v}: ${JSON.stringify(res.errors)}`);
        expect(res.mode.meta.id, `${mode}/${v}`).toBe(latest.mode.meta.id);
        expect(res.mode.meta.version, `${mode}/${v}`).toBe(v);
        expect(compareVersions(v, latest.mode.meta.version), `${mode}/${v}`).toBeLessThan(0);
      }
    }
  });
});
