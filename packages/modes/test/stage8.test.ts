import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_DATA_FORMAT, loadMode } from "../src/index.js";

const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const shipped = () => read(join(import.meta.dirname, "../../../modes/crowns-and-blades"));
const load = (files: Record<string, string>) => {
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  return res.mode;
};

describe("mode data for 0.8.0", () => {
  it("ships border control, gold per head and capital prestige", () => {
    const m = load(shipped());
    expect(MODE_DATA_FORMAT).toBe(6);
    expect(m.format).toBe(6);
    expect(m.rules.control.borderPerRound).toBe(25);
    expect(m.rules.economy.goldPerPopulation).toBe(5);
    expect(m.rules.economy.capitalPrestigePerRound).toBe(1);
  });

  it("loads a 0.7.0 rules file without the new keys with the shipped values", () => {
    const files = shipped();
    files["rules.yaml"] = files["rules.yaml"]!
      .split("\n")
      .map((l) => l.replace(/\s*#.*$/, "")) // comments mention the keys
      .filter((l) => !/^\s*(borderPerRound|goldPerPopulation|capitalPrestigePerRound):/.test(l))
      .join("\n")
      .replace(/control: \{ perRound: 25, borderPerRound: 25, claimAt: 100 \}/, "control: { perRound: 25, claimAt: 100 }");
    expect(files["rules.yaml"]).not.toMatch(/borderPerRound|goldPerPopulation|capitalPrestigePerRound/);
    const m = load(files);
    expect(m.rules.control.borderPerRound).toBe(25);
    expect(m.rules.economy.goldPerPopulation).toBe(5);
    expect(m.rules.economy.capitalPrestigePerRound).toBe(1);
  });

  it("accepts a purpose text on research entries in both languages only", () => {
    const files = shipped();
    const withText = files["research.yaml"]!.replace(
      'f1_a: { name: { en: "Farm", de: "Hof" }, cost: 100, unlocks: ["building:farm"] }',
      'f1_a: { name: { en: "Farm", de: "Hof" }, cost: 100, unlocks: ["building:farm"], text: { en: "Feeds your people.", de: "Ernährt dein Volk." } }',
    );
    expect(load({ ...files, "research.yaml": withText }).research.foundational_1!.groups.agriculture!.nodes.f1_a!.text).toEqual({ en: "Feeds your people.", de: "Ernährt dein Volk." });
    const half = withText.replace(', de: "Ernährt dein Volk."', "");
    expect(loadMode({ ...files, "research.yaml": half }).ok).toBe(false);
  });
});
