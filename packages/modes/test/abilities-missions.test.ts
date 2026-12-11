import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_DATA_FORMAT, MODE_FILES, loadMode } from "../src/index.js";

const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const shipped = () => read(join(import.meta.dirname, "../../../modes/crowns-and-blades"));

describe("abilities and start missions in the mode files", () => {
  it("types the abilities with cost, cooldown and duration", () => {
    const res = loadMode(shipped());
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const a = res.mode.abilities;
    expect(MODE_DATA_FORMAT).toBeGreaterThanOrEqual(5);
    expect(a.forced_march!.cost).toEqual({ prestige: 15 });
    expect(a.forced_march!.cooldown).toBe(1);
    expect(a.spread_rumors!.rounds).toBe(2);
    expect(a.ceasefire!.rounds).toBe(3);
    expect(a.ceasefire!.cooldown).toBe(8);
    expect(a.iron_supply!.cost).toBeNull();
  });

  it("ships start missions in both languages", () => {
    expect(MODE_FILES).toContain("missions");
    const res = loadMode(shipped());
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const missions = Object.values(res.mode.missions);
    expect(missions.length).toBeGreaterThanOrEqual(8);
    for (const m of missions) {
      expect(m.name.de && m.story.de && m.objective.de).toBeTruthy();
      expect(m.deadlineRounds === null || m.deadlineRounds >= 1).toBe(true);
    }
  });

  it("holds the ability numbers in the rules", () => {
    const res = loadMode(shipped());
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    expect(res.mode.rules.abilities).toEqual({ researchPointsPerGold: 1, prestigeResearchPrice: 10, spyNetworkRange: 2, diversionPct: 10, enemyLandHealingPct: 50 });
  });

  it("reports an unknown key in a mission with its file", () => {
    const files = shipped();
    files["missions.yaml"] = files["missions.yaml"]!.replace("deadlineRounds:", "bogus: 1\n  deadlineRounds:");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.file === "missions.yaml")).toBe(true);
  });

  it("refuses an ability whose cost names an unknown resource", () => {
    const files = shipped();
    files["abilities.yaml"] = files["abilities.yaml"]!.replace("cost: { prestige: 15 }", "cost: { glory: 15 }");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.file === "abilities.yaml" && /glory/.test(e.message))).toBe(true);
  });
});
