import { describe, expect, it } from "vitest";
import { generateMap } from "../src/mapgen.js";
import { axialKey, distance, neighbors } from "../src/hex.js";
import type { MapParams } from "../src/mapkey.js";
import type { FieldState } from "../src/types.js";
import { burningWorlds, crowns } from "./helpers.js";

const mode = crowns();
const params = (over: Partial<MapParams> = {}): MapParams => ({ seed: 4242, ...mode.mapgen.defaults, ...over });

function index(fields: FieldState[]) {
  return new Map(fields.map((f) => [axialKey(f), f]));
}

function riverComponents(fields: FieldState[]): FieldState[][] {
  const byKey = index(fields);
  const isRiver = (f: FieldState) => f.terrain === "river" || f.terrain === "ford";
  const seen = new Set<string>();
  const comps: FieldState[][] = [];
  for (const f of fields) {
    if (!isRiver(f) || seen.has(f.id)) continue;
    const comp: FieldState[] = [];
    const stack = [f];
    seen.add(f.id);
    while (stack.length) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (const n of neighbors(cur)) {
        const nf = byKey.get(axialKey(n));
        if (nf && isRiver(nf) && !seen.has(nf.id)) {
          seen.add(nf.id);
          stack.push(nf);
        }
      }
    }
    comps.push(comp);
  }
  return comps;
}

describe("generateMap", () => {
  it("never boxes a realm in: every start has at least two passable neighbours (0.11.0)", () => {
    for (const m of [mode, burningWorlds()]) {
      for (let seed = 1; seed <= 60; seed++) {
        const map = generateMap({ seed, ...m.mapgen.defaults }, 4, m);
        const byKey = index(map.fields);
        for (const id of map.spawns) {
          const f = map.fields.find((x) => x.id === id)!;
          const around = neighbors(f).map((n) => byKey.get(axialKey(n))).filter((n): n is FieldState => !!n);
          const open = around.filter((n) => m.terrain[n.terrain]!.passable).length;
          expect(open, `${m.meta.id} seed ${seed} ${id}`).toBeGreaterThanOrEqual(Math.min(2, around.length));
        }
      }
    }
  });

  it.each([[2, 1], [50, 4], [1000, 6]])("creates exactly %d fields with unique ids", (hexCount, players) => {
    const { fields, spawns } = generateMap(params({ hexCount }), players, mode);
    expect(fields).toHaveLength(hexCount);
    expect(new Set(fields.map((f) => f.id)).size).toBe(hexCount);
    for (const f of fields) expect(f.id).toMatch(/^[A-Z]-\d{3}$/);
    expect(new Set(fields.map(axialKey)).size).toBe(hexCount);
    expect(spawns).toHaveLength(players);
  });

  it.each([50, 1000])("builds rivers of at least 5 fields with a ford (%d hexes)", (hexCount) => {
    const { fields } = generateMap(params({ hexCount, rivers: 3 }), 2, mode);
    const comps = riverComponents(fields);
    expect(comps.length).toBeGreaterThan(0);
    for (const c of comps) {
      expect(c.length).toBeGreaterThanOrEqual(5);
      expect(c.some((f) => f.terrain === "ford")).toBe(true);
    }
  });

  it("places quicksand only next to two desert fields", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { fields } = generateMap(params({ seed, hexCount: 400, weights: { ...mode.mapgen.defaults.weights, quicksand: 20, desert: 20 } }), 2, mode);
      const byKey = index(fields);
      const quick = fields.filter((f) => f.terrain === "quicksand");
      for (const q of quick) {
        const deserts = neighbors(q).filter((n) => byKey.get(axialKey(n))?.terrain === "desert").length;
        expect(deserts).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("spawns players on plains, never on high mountains, spread out", () => {
    const { fields, spawns } = generateMap(params({ hexCount: 50 }), 4, mode);
    const byId = new Map(fields.map((f) => [f.id, f]));
    const spawnFields = spawns.map((id) => byId.get(id)!);
    for (const s of spawnFields) {
      expect(s.terrain).toBe("plains");
      expect(s.terrain).not.toBe("high_mountains");
    }
    for (let i = 0; i < spawnFields.length; i++)
      for (let j = i + 1; j < spawnFields.length; j++) expect(distance(spawnFields[i]!, spawnFields[j]!)).toBeGreaterThanOrEqual(3);
  });

  it("is deterministic for the same parameters and player count", () => {
    expect(generateMap(params(), 4, mode)).toEqual(generateMap(params(), 4, mode));
  });

  it("changes with the seed", () => {
    const a = generateMap(params({ seed: 1 }), 4, mode).fields.map((f) => f.terrain);
    const b = generateMap(params({ seed: 2 }), 4, mode).fields.map((f) => f.terrain);
    expect(a).not.toEqual(b);
  });

  it("starts every field unowned, without buildings and roads", () => {
    const { fields } = generateMap(params(), 2, mode);
    for (const f of fields) {
      expect(f.ownerId).toBeNull();
      expect(f.buildings).toEqual([]);
      expect(f.road).toBe(false);
      expect(f.baseTerrain).toBe(f.terrain);
    }
  });

  it("refuses more players than the map can hold", () => {
    expect(() => generateMap(params({ hexCount: 2 }), 5, mode)).toThrow(/MAP_TOO_SMALL/);
  });
});
