import { describe, expect, it } from "vitest";
import { loadMode } from "@warforge/modes";
import { CROWNS_DIR, readModeDir } from "./read-mode.js";

const files = () => readModeDir(CROWNS_DIR);

describe("crowns-and-blades economy data", () => {
  it("validates buildings and research with strict schemas", () => {
    const res = loadMode(files());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { buildings, research, rules } = res.mode;
    expect(buildings.farm!.cost).toEqual({ gold: 500, wood: 200 });
    expect(buildings.farm!.effect.foodPerYear).toBe(60);
    expect(buildings.farm!.extensions.windmill!.buildTime).toBe(rules.economy.extensionBuildTime);
    expect(buildings.capital!.levels!.castle!.after).toBe("fortified_city");
    expect(research.foundational_1!.groups.agriculture!.nodes.f1_a!.cost).toBe(100);
    expect(research.foundational_3!.groups.applied_sciences!.exclusive).toBe(true);
    expect(rules.economy).toMatchObject({ foodPerPopulation: 1, growthEveryRounds: 2, growthEveryRoundsSpring: 1, maxExtensions: 2, harvestSeason: "autumn" });
    expect(rules.economy.market).toEqual({ stepPct: 2, driftPct: 10 });
  });

  it("reports an unknown resource in a building cost with file and line", () => {
    const f = files();
    f["buildings.yaml"] = f["buildings.yaml"]!.replace("cost: { gold: 500, wood: 200 }", "cost: { gold: 500, timber: 200 }");
    const line = f["buildings.yaml"]!.split("\n").findIndex((l) => l.includes("timber")) + 1;
    const res = loadMode(f);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "buildings.yaml", line, message: expect.stringMatching(/timber/) }));
  });

  it("reports a building that requires an unknown research node", () => {
    const f = files();
    f["buildings.yaml"] = f["buildings.yaml"]!.replace("requires: f1_a", "requires: f9_z");
    const res = loadMode(f);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "buildings.yaml", message: expect.stringMatching(/f9_z/) }));
  });

  it("reports research that unlocks something unknown", () => {
    const f = files();
    f["research.yaml"] = f["research.yaml"]!.replace('unlocks: ["building:farm"]', 'unlocks: ["building:windfarm"]');
    const res = loadMode(f);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "research.yaml", message: expect.stringMatching(/windfarm/) }));
  });

  it("reports a research tier that needs an unknown capital level", () => {
    const f = files();
    f["research.yaml"] = f["research.yaml"]!.replace("requires: castle", "requires: big_castle");
    const res = loadMode(f);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors).toContainEqual(expect.objectContaining({ file: "research.yaml", message: expect.stringMatching(/big_castle/) }));
  });
});
