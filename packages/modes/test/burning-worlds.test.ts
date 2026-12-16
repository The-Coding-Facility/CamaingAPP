import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_FILES, OPTIONAL_MODE_FILES, loadMode } from "../src/index.js";

const root = join(import.meta.dirname, "../../../modes/burning-worlds");
const shipped = (): Record<string, string> => Object.fromEntries(readdirSync(root).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(root, f), "utf8")]));
const load = () => {
  const res = loadMode(shipped());
  if (!res.ok) throw new Error(JSON.stringify(res.errors, null, 1));
  return res.mode;
};
/** Glyph names the client can draw (apps/client/src/map/glyphs.tsx). */
const glyphs = () => {
  const src = readFileSync(join(import.meta.dirname, "../../../apps/client/src/map/glyphs.tsx"), "utf8");
  const table = src.slice(src.indexOf("export const GLYPHS"), src.indexOf("};", src.indexOf("export const GLYPHS")));
  return new Set([...table.matchAll(/^\s+([a-z]+):\s*"/gm)].map((m) => m[1]!));
};

describe("Burning Worlds mode data (0.11.0)", () => {
  it("ships every mode file and loads without errors", () => {
    expect(Object.keys(shipped()).sort()).toEqual([...MODE_FILES, ...OPTIONAL_MODE_FILES].map((f) => `${f}.yaml`).sort());
    const m = load();
    expect(m.meta.id).toBe("burning-worlds");
    expect(m.meta.defaultTheme).toBe("scifi");
    expect(m.mapgen.topology).toBe("hex");
  });

  it("has Credits and (0.2.0) the factions' special resource only", () => {
    const m = load();
    expect(Object.keys(m.resources)).toEqual(["gold", "faction_resource"]);
    expect(m.resources.faction_resource!.market).toBeNull();
    expect(m.resources.gold!.name.en).toBe("Credits");
    expect(m.resources.gold!.market).toBeNull();
    expect(m.rules.research.currency).toBe("gold");
    expect(m.rules.claim.prestige).toBe(0);
  });

  it("has buildings without extensions and room for one building per territory", () => {
    const m = load();
    for (const [id, b] of Object.entries(m.buildings)) {
      expect(b.extensions, id).toEqual({});
      expect(b.slot, id).toBe(true);
    }
    expect(m.buildings.settlement).toBeUndefined();
    expect(m.buildings.road).toBeUndefined();
    for (const [id, t] of Object.entries(m.terrain)) {
      expect(t.slots, id).toBe(t.passable && t.claimable ? 1 : 0);
      expect(t.bonusSlots, id).toBe(0);
    }
  });

  it("has a hideout with three levels that earn Credits, upgraded through research", () => {
    const m = load();
    const levels = m.buildings.capital!.levels!;
    expect(Object.keys(levels)).toEqual(["hideout", "fortified_hideout", "stronghold"]);
    expect(m.labels.capital!.en).toBe("Hideout");
    const income = Object.values(levels).map((l) => l.goldPerRound);
    expect(income.every((v, i) => v > 0 && (i === 0 || v > income[i - 1]!))).toBe(true);
    const unlocks = Object.values(m.research).flatMap((t) => Object.values(t.groups).flatMap((g) => Object.values(g.nodes).flatMap((n) => n.unlocks)));
    expect(unlocks).toEqual(expect.arrayContaining(["capital:fortified_hideout", "capital:stronghold"]));
    expect(unlocks.every((u) => u.startsWith("building:") || u.startsWith("capital:"))).toBe(true);
    const free = Object.entries(m.buildings).filter(([id, b]) => id !== "capital" && b.requires === null);
    expect(free.length).toBeGreaterThanOrEqual(4);
    expect(m.rules.start.territory).toBeGreaterThan(0);
  });

  it("gives every faction (0.2.0) a faction type with its special resource and 4 abilities", () => {
    const m = load();
    expect(Object.keys(m.factions)).toHaveLength(15);
    for (const [id, f] of Object.entries(m.factions)) {
      expect(f.type, id).toBe(id);
      expect(f.resource, id).toBeDefined();
      expect(f.traits, id).toHaveLength(4);
    }
  });

  it("has no diplomacy, merchants, market, edicts, abilities, operations, morale or wagon start", () => {
    const m = load();
    expect(m.diplomacy.enabled).toBe(false);
    expect(m.merchants.enabled).toBe(false);
    expect(Object.keys(m.edicts.interventions).length + Object.keys(m.edicts.rituals).length + Object.keys(m.edicts.decrees).length).toBe(0);
    expect(m.abilities).toEqual({});
    expect(m.operations).toEqual({});
    expect(m.rules.morale).toBeUndefined();
    expect(m.rules.start.wagon).toBeUndefined();
    expect(m.units.foodShips).toBeUndefined();
  });

  it("has random events, catastrophes, weather and start missions that use Credits only", () => {
    const m = load();
    expect(Object.keys(m.events.random.events).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(m.events.catastrophes).length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(m.weather).length).toBeGreaterThanOrEqual(4);
    expect(Object.keys(m.missions).length).toBeGreaterThanOrEqual(5);
    const amounts = [
      ...Object.values(m.events.random.events).map((e) => e.effect.gain ?? {}),
      ...Object.values(m.events.catastrophes).map((e) => e.effect.gain ?? {}),
      ...Object.values(m.missions).flatMap((x) => [x.reward, x.penalty]),
    ];
    for (const a of amounts) for (const res of Object.keys(a)) expect(res).toBe("gold");
    expect(Object.values(m.events.random.events).some((e) => e.effect.action === "merchant")).toBe(false);
  });

  it("only uses signs the app can draw", () => {
    const known = glyphs();
    for (const [id, b] of Object.entries(m().buildings)) if (b.icon) expect(known.has(b.icon), `${id}: ${b.icon}`).toBe(true);
    function m() {
      return load();
    }
  });
});
