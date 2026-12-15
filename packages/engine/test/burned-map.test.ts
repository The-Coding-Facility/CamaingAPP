import { describe, expect, it } from "vitest";
import { createGame } from "../src/game.js";
import { axialKey, distance, neighbors } from "../src/hex.js";
import { generateMap } from "../src/mapgen.js";
import { decodeMapKey, encodeMapKey, weightKeys, type MapParams } from "../src/mapkey.js";
import type { FieldState } from "../src/types.js";
import { burningWorlds, crowns, settings } from "./helpers.js";

const mode = burningWorlds();
const keys = weightKeys(mode);
const burned = (seed: number, openPct: number, hexCount = 80): MapParams => ({ seed, hexCount, rivers: 2, ruins: true, camps: false, weights: { ...mode.mapgen.defaults.weights }, variant: 1, openPct });
const CITY = new Set(Object.keys(mode.mapgen.variants!.burned!.clusters.terrains));
const OPEN = new Set(Object.keys(mode.mapgen.variants!.burned!.open.terrains));

/** Connected groups of city fields. */
function clusters(fields: FieldState[]): FieldState[][] {
  const byKey = new Map(fields.map((f) => [axialKey(f), f]));
  const seen = new Set<string>();
  const out: FieldState[][] = [];
  for (const f of fields) {
    if (!CITY.has(f.terrain) || seen.has(f.id)) continue;
    const group: FieldState[] = [];
    const todo = [f];
    seen.add(f.id);
    while (todo.length) {
      const c = todo.pop()!;
      group.push(c);
      for (const n of neighbors(c)) {
        const g = byKey.get(axialKey(n));
        if (g && CITY.has(g.terrain) && !seen.has(g.id)) {
          seen.add(g.id);
          todo.push(g);
        }
      }
    }
    out.push(group);
  }
  return out;
}

describe("the Burned map variant of Burning Worlds (0.12.0)", () => {
  it("keeps the variant and the desert share in the map key; old keys stay standard maps", () => {
    const key = encodeMapKey(burned(4242, 70), keys);
    const back = decodeMapKey(key, keys);
    expect(back.variant).toBe(1);
    expect(back.openPct).toBe(70);
    expect(back.seed).toBe(4242);
    const old = decodeMapKey("MAP-20000-00GS2-HWYAE-G4M88");
    expect(old.variant ?? 0).toBe(0);
    expect(old.openPct).toBeUndefined();
    const std = { seed: 9, ...crowns().mapgen.defaults };
    expect(encodeMapKey({ ...std, variant: 0 })).toBe(encodeMapKey(std));
  });

  it("holds only desert, dunes, cities and ruins, and no lava channels", () => {
    for (const seed of [1, 2, 3]) {
      const { fields } = generateMap(burned(seed, 60), 4, mode);
      const kinds = new Set(fields.map((f) => f.terrain));
      for (const k of kinds) expect(OPEN.has(k) || CITY.has(k)).toBe(true);
      expect([...kinds].some((k) => CITY.has(k))).toBe(true);
      expect([...kinds].some((k) => OPEN.has(k))).toBe(true);
    }
  });

  it("has only desert and dunes at 100 % desert", () => {
    const { fields } = generateMap(burned(7, 100), 4, mode);
    expect(fields.every((f) => OPEN.has(f.terrain))).toBe(true);
  });

  it("builds cities as round clusters: a single field or a field with its ring(s), never chains", () => {
    for (const seed of [11, 12, 13, 14]) {
      const { fields } = generateMap(burned(seed, 40, 120), 4, mode);
      const groups = clusters(fields);
      expect(groups.length).toBeGreaterThan(1);
      for (const g of groups) {
        const disc = g.some((centre) => {
          const r = Math.max(...g.map((x) => distance(centre, x)));
          const within = fields.filter((x) => distance(centre, x) <= r);
          return within.length === g.length && within.every((x) => g.includes(x));
        });
        expect(disc).toBe(true);
      }
    }
  });

  it("lands about the asked share of city fields", () => {
    const { fields } = generateMap(burned(21, 70, 150), 4, mode);
    const share = fields.filter((f) => CITY.has(f.terrain)).length / fields.length;
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.45);
  });

  it("starts a campaign on a Burned map with the terrain rules of the variant", () => {
    const s = createGame({ mode, settings: { ...settings({ playerCount: 3 }), mapKey: encodeMapKey(burned(77, 60), keys) }, players: [
      { id: "A", name: "Anna", factionId: "gang_1", color: "#e8545b" },
      { id: "B", name: "Brand", factionId: "gang_2", color: "#5b8fd1" },
      { id: "C", name: "Cleo", factionId: "gang_3", color: "#4fbf6a" },
    ] });
    for (const f of Object.values(s.fields)) expect(OPEN.has(f.terrain) || CITY.has(f.terrain)).toBe(true);
    expect(mode.terrain.city!.outputBonusPct).toEqual({ gold: 25 });
    expect(mode.terrain.dune!.slowIfNotOwned).toBe(true);
    expect(mode.terrain.desert!.slowIfNotOwned).toBe(false);
    expect(mode.terrain.ruins!.tacticalAdvantage.defender).toBe(1);
  });
});
