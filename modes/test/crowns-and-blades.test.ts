import { describe, expect, it } from "vitest";
import { loadMode, type ModeData } from "@warforge/modes";
import { CROWNS_DIR, readModeDir } from "./read-mode.js";

function load(): ModeData {
  const res = loadMode(readModeDir(CROWNS_DIR));
  if (!res.ok) throw new Error(JSON.stringify(res.errors, null, 2));
  return res.mode;
}

function collectTexts(value: unknown, path: string, out: { path: string; en: unknown; de: unknown }[]) {
  if (Array.isArray(value)) value.forEach((v, i) => collectTexts(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if ("en" in o || "de" in o) out.push({ path, en: o.en, de: o.de });
    else for (const [k, v] of Object.entries(o)) collectTexts(v, `${path}.${k}`, out);
  }
}

describe("Crowns and Blades core data", () => {
  it("loads without errors", () => {
    expect(load().meta.id).toBe("crowns-and-blades");
  });
  it("gives plains two slots plus one bonus slot", () => {
    const t = load().terrain.plains!;
    expect(t.slots).toBe(2);
    expect(t.bonusSlots).toBe(1);
  });
  it("gives frozen rivers +2 tactical advantage for the defender", () => {
    expect(load().terrain.frozen_river!.tacticalAdvantage.defender).toBe(2);
  });
  it("lets quicksand spawn only next to two desert fields", () => {
    expect(load().terrain.quicksand!.spawn.requiresAdjacent).toEqual({ terrain: "desert", min: 2 });
  });
  it("freezes rivers in winter and thaws them afterwards", () => {
    const t = load().terrain;
    expect(t.river!.seasonTransform).toEqual({ winter: "frozen_river" });
    expect(t.frozen_river!.revertsTo).toBe("river");
    expect(t.frozen_river!.destroyBuildingsOnRevert).toBe(true);
    expect(t.river!.passable).toBe(false);
    expect(t.high_mountains!.passable).toBe(false);
  });
  it("has the weather table of the design", () => {
    const w = load().weather;
    expect(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.chance]))).toEqual({ calm: 70, rain: 15, thunderstorm: 5, sandstorm: 5, arcane_storm: 5 });
    expect(w.thunderstorm!.moveMultiplier).toBe(2);
  });
  it("orders the seasons spring to winter", () => {
    expect(load().seasons.map((s) => s.id)).toEqual(["spring", "summer", "autumn", "winter"]);
  });
  it("has the 16 neutral factions", () => {
    expect(Object.keys(load().factions).sort()).toEqual(
      ["beastfolk_1", "chaos_1", "chaos_2", "chaos_3", "chaos_4", "dwarfs", "elves_1", "elves_2", "elves_3", "humans_1", "humans_2", "humans_3", "orcs", "rats", "undead_1", "undead_2"],
    );
  });
  it("uses the design's rule defaults", () => {
    const r = load().rules;
    expect(r.ap).toEqual({ perRound: 3, max: 6 });
    expect(r.control).toEqual({ perRound: 25, claimAt: 100 });
    expect(r.claim.prestige).toBe(5);
    expect(r.vision).toEqual({ unit: 1, army: 2, claimed: 1, built: 2, watchtower: 4 });
    expect(r.seasons.roundsPerSeason).toBe(3);
  });
  it("caps prestige at 200 and sells food at 10 (5–30)", () => {
    const res = load().resources;
    expect(res.prestige!.max).toBe(200);
    expect(res.gems!.max).toBe(100);
    expect(res.plunder!.max).toBe(200);
    expect(res.food!.market).toEqual({ start: 10, min: 5, max: 30 });
  });
  it("has English and German text everywhere", () => {
    const mode = load();
    const texts: { path: string; en: unknown; de: unknown }[] = [];
    collectTexts(mode, "mode", texts);
    expect(texts.length).toBeGreaterThan(50);
    for (const t of texts) {
      expect(typeof t.en === "string" && t.en.length > 0, `${t.path}.en`).toBe(true);
      expect(typeof t.de === "string" && t.de.length > 0, `${t.path}.de`).toBe(true);
    }
  });
});
