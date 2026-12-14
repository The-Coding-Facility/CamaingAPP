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

describe("mode data for 0.9.0", () => {
  it("ships capital food, Close Borders and format 7", () => {
    const m = load(shipped());
    expect(MODE_DATA_FORMAT).toBeGreaterThanOrEqual(7);
    expect(m.rules.economy.capitalFoodPerRound).toBe(25);
    expect(m.edicts.decrees.close_borders).toEqual({
      name: { en: "Close Borders", de: "Grenzen schließen" },
      text: expect.objectContaining({ en: expect.any(String), de: expect.any(String) }),
      cost: { ap: 1, prestige: 1 },
      delay: { on: 1, off: 1 },
      upkeep: {},
      mods: { noGrowth: 1 },
    });
  });

  it("gives every building and extension a sign", () => {
    const m = load(shipped());
    for (const [id, b] of Object.entries(m.buildings)) {
      expect(b.icon, id).toMatch(/^[a-z]+$/);
      for (const [x, e] of Object.entries(b.extensions)) expect(e.icon, `${id}.${x}`).toMatch(/^[a-z]+$/);
    }
  });

  it("loads a 0.8.0 rules file without capital food with 25", () => {
    const files = shipped();
    files["rules.yaml"] = files["rules.yaml"]!.split("\n").filter((l) => !/^\s*capitalFoodPerRound:/.test(l)).join("\n");
    expect(load(files).rules.economy.capitalFoodPerRound).toBe(25);
  });

  it("keeps decrees without cost or delay valid", () => {
    const m = load(shipped());
    expect(m.edicts.decrees.tax_reform!.cost).toBeUndefined();
    expect(m.edicts.decrees.tax_reform!.delay).toBeUndefined();
  });
});
