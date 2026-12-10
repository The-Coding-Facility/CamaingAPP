import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_DATA_FORMAT, loadMode } from "../src/index.js";

const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const shipped = () => read(join(import.meta.dirname, "../../../modes/crowns-and-blades"));

describe("realm mode data", () => {
  it("loads typed edicts, events, diplomacy and victory rules", () => {
    const res = loadMode(shipped());
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const m = res.mode;
    expect(MODE_DATA_FORMAT).toBeGreaterThanOrEqual(4);
    expect(m.edicts.interventions.quarantine!.effect.mods!.quarantine).toBe(1);
    expect(m.edicts.decrees.tax_reform!.mods.goldIncomePct).toBe(15);
    expect(m.edicts.rituals.spread_plague!.faction).toBe("chaos_3");
    expect(m.events.catastrophes.great_plague!.effect).toEqual({ action: "infect", fields: 3 });
    expect(m.events.random.events.rebellion!.effect.action).toBe("unrest");
    expect(m.diplomacy.treaties.blood_pact.advanced).toBe(true);
    expect(m.diplomacy.treaties.peace_treaty.requires).toBe("treaty:peace_treaty");
    expect(m.diplomacy.treaties.non_aggression.requires).toBeNull();
    expect(m.rules.victory.score.field).toBe(10);
  });

  it("reports a ritual of an unknown faction with its line", () => {
    const files = shipped();
    files["edicts.yaml"] = files["edicts.yaml"]!.replace("faction: chaos_3", "faction: nobody");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.find((e) => e.file === "edicts.yaml" && e.message.includes("nobody"))!.line).toBeGreaterThan(0);
  });

  it("reports an event that requires an unknown building", () => {
    const files = shipped();
    files["events.yaml"] = files["events.yaml"]!.replace("requires: deep_shaft", "requires: nothing_here");
    const res = loadMode(files);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.file === "events.yaml" && e.message.includes("nothing_here"))).toBe(true);
  });

  it("rejects an unknown effect action", () => {
    const files = shipped();
    files["events.yaml"] = files["events.yaml"]!.replace("action: infect, fields: 3", "action: meteor, fields: 3");
    expect(loadMode(files).ok).toBe(false);
  });
});
