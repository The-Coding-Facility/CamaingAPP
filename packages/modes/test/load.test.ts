import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_FILES, getModeLogic, loadMode, registerModeLogic, tx } from "../src/index.js";

const dir = join(import.meta.dirname, "fixtures/minimal");
const minimal = (): Record<string, string> =>
  Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), "utf8")]));

describe("loadMode", () => {
  it("knows all 19 mode files", () => {
    expect(MODE_FILES).toHaveLength(19);
  });

  it("loads a valid mode folder", () => {
    const res = loadMode(minimal());
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mode.meta.id).toBe("minimal");
      expect(res.mode.terrain.plains!.slots).toBe(2);
      expect(res.mode.seasons.map((s) => s.id)).toEqual(["spring", "summer", "autumn", "winter"]);
    }
  });

  it("reports a wrong type with file, line and path", () => {
    const files = minimal();
    files["terrain.yaml"] = files["terrain.yaml"]!.replace("slots: 2", 'slots: "two"');
    const line = files["terrain.yaml"]!.split("\n").findIndex((l) => l.includes('slots: "two"')) + 1;
    expect(line).toBe(4);
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "terrain.yaml", line: 4, path: "plains.slots" }));
  });

  it("reports a missing file", () => {
    const files = minimal();
    delete files["weather.yaml"];
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "weather.yaml", message: expect.stringMatching(/missing/i) }));
  });

  it("reports malformed YAML with the parser's line", () => {
    const files = minimal();
    files["rules.yaml"] = "ap: { perRound: 3\nmove: [\n";
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const err = res.errors.find((e) => e.file === "rules.yaml");
      expect(err).toBeDefined();
      expect(err!.line).toBeGreaterThanOrEqual(1);
    }
  });

  it("rejects weather chances that do not add up to 100", () => {
    const files = minimal();
    files["weather.yaml"] = files["weather.yaml"]!.replace("chance: 100", "chance: 90");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "weather.yaml", message: expect.stringMatching(/100/) }));
  });

  it("rejects a season transform to an unknown terrain", () => {
    const files = minimal();
    files["terrain.yaml"] += "  seasonTransform: { winter: lava }\n";
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "terrain.yaml", message: expect.stringMatching(/lava/) }));
  });
});

describe("tx", () => {
  it("picks the requested language", () => {
    expect(tx({ en: "Farm", de: "Hof" }, "de")).toBe("Hof");
    expect(tx({ en: "Farm", de: "Hof" }, "en")).toBe("Farm");
  });
});

describe("mode logic registry", () => {
  it("returns registered logic and an empty object otherwise", () => {
    const logic = { onSeasonChange: () => undefined };
    registerModeLogic("test-mode", logic);
    expect(getModeLogic("test-mode")).toBe(logic);
    expect(getModeLogic("unknown")).toEqual({});
  });
});
