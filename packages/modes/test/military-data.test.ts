import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_DATA_FORMAT, loadMode } from "../src/index.js";

const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const shipped = () => read(join(import.meta.dirname, "../../../modes/crowns-and-blades"));

describe("military mode data", () => {
  it("loads the shipped mode with typed military data", () => {
    const res = loadMode(shipped());
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const m = res.mode;
    expect(MODE_DATA_FORMAT).toBeGreaterThanOrEqual(4);
    expect(m.format).toBe(MODE_DATA_FORMAT);
    // Owner's call: players start without an army and recruit their first troops.
    expect(m.units.startForces).toEqual([]);
    expect(m.resources.research_points!.start).toBe(400);
    expect(m.buildings.capital!.levels!.fortified_city!.researchPerRound).toBe(20);
    expect(m.buildings.capital!.levels!.imperial_residence!.researchPerRound).toBe(100);
    expect(m.units.types.infantry!.baseLimit).toBeGreaterThan(0);
    expect(m.units.population).toEqual({ character: 1, perTenModels: 4, minPerUnit: 4 });
    expect(m.units.recruitment).toEqual({ goldPerRound: 100, minRounds: 1 });
    expect(m.units.supply.goods.arrows).toMatchObject({ character: 4, perModel: 2, siege: 15 });
    expect(m.units.supply.streakForBonus).toBe(3);
    expect(Object.keys(m.battle.injuries.character.twoD6).map(Number).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(m.battle.rewards.winnerPrestige).toBe(5);
    expect(m.merchants.types.A.maxPerOffer).toBe(10);
    expect(m.merchants.items.length).toBeGreaterThan(0);
    expect(m.factions.orcs!.traits.find((t) => t.id === "double_plunder")!.effects).toEqual({ plunderMultiplier: 2 });
  });

  it("reports an unknown unit type in a start force with its line", () => {
    const files = shipped();
    files["units.yaml"] = files["units.yaml"]!.replace("startForces: []", "startForces:\n  - name: { en: Guard, de: Wache }\n    soldiers:\n      - { kind: unit, name: Guards, typeId: dragonriders, models: 10, points: 100 }");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const err = res.errors.find((e) => e.file === "units.yaml" && e.message.includes("dragonriders"))!;
      expect(err.line).toBeGreaterThan(0);
    }
  });

  it("reports an unknown supply good", () => {
    const files = shipped();
    files["units.yaml"] = files["units.yaml"]!.replace("  arrows:", "  sling_stones:");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
  });
});
