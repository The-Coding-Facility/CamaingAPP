import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import { createGame } from "../src/game.js";
import { axialKey, neighbors } from "../src/hex.js";
import { generateMap } from "../src/mapgen.js";
import { decodeMapKey, encodeMapKey, type MapParams } from "../src/mapkey.js";
import { projectFor } from "../src/project.js";
import { adjacentIds, areAdjacent, fieldDistance, fieldsWithin, type TopologyState } from "../src/topology.js";
import type { FieldState } from "../src/types.js";
import { crowns, PLAYERS, settings } from "./helpers.js";

/** Crowns and Blades data on a routes map (the topology is data, so any mode can use it). */
function routesMode(): ModeData {
  const m = structuredClone(crowns());
  m.mapgen.topology = "routes";
  m.mapgen.routes = { minSpacing: 2, nearest: 2 };
  return m;
}

const field = (id: string, q: number, r: number): FieldState => ({ id, q, r, terrain: "plains", baseTerrain: "plains", ownerId: null, controlBy: {}, road: false, buildings: [], camp: false });

/** A–B–C in a line, D alone. */
const chain: TopologyState = {
  fields: { A: field("A", 0, 0), B: field("B", 4, 0), C: field("C", 8, 0), D: field("D", 0, 6) },
  routes: [["A", "B"], ["B", "C"]],
};

describe("map topology", () => {
  it("uses the six hex neighbours on hex maps", () => {
    const fields = Object.fromEntries([field("O", 0, 0), ...neighbors({ q: 0, r: 0 }).map((n, i) => field(`N${i}`, n.q, n.r)), field("X", 3, 0)].map((f) => [f.id, f]));
    const hex: TopologyState = { fields };
    expect(adjacentIds(hex, "O").sort()).toEqual(["N0", "N1", "N2", "N3", "N4", "N5"]);
    expect(areAdjacent(hex, "O", "N3")).toBe(true);
    expect(areAdjacent(hex, "O", "X")).toBe(false);
    expect(fieldDistance(hex, "O", "X")).toBe(3);
  });

  it("follows the routes on routes maps", () => {
    expect(adjacentIds(chain, "B").sort()).toEqual(["A", "C"]);
    expect(areAdjacent(chain, "A", "C")).toBe(false);
    expect(fieldDistance(chain, "A", "C")).toBe(2);
    expect(fieldDistance(chain, "A", "A")).toBe(0);
    expect(fieldDistance(chain, "A", "D")).toBe(Infinity);
    expect([...fieldsWithin(chain, "A", 1)].sort()).toEqual(["A", "B"]);
  });
});

describe("routes map generation", () => {
  const mode = routesMode();
  const params = (over: Partial<MapParams> = {}): MapParams => ({ seed: 777, ...mode.mapgen.defaults, hexCount: 30, rivers: 3, ...over });

  const segmentsCross = (a: FieldState, b: FieldState, c: FieldState, d: FieldState) => {
    const px = (f: FieldState) => ({ x: Math.sqrt(3) * (f.q + f.r / 2), y: 1.5 * f.r });
    const [p, q2, r, s] = [px(a), px(b), px(c), px(d)];
    const cross = (o: { x: number; y: number }, u: { x: number; y: number }, v: { x: number; y: number }) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
    const d1 = cross(r, s, p), d2 = cross(r, s, q2), d3 = cross(p, q2, r), d4 = cross(p, q2, s);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };

  it("places the planets apart and joins them all without crossing routes", () => {
    const { fields, routes } = generateMap(params(), 4, mode);
    expect(fields).toHaveLength(30);
    expect(routes).toBeDefined();
    const byId = new Map(fields.map((f) => [f.id, f]));
    const topo: TopologyState = { fields: Object.fromEntries(byId), routes };
    for (const f of fields) expect(adjacentIds(topo, f.id).length, f.id).toBeGreaterThan(0);
    for (const f of fields) expect(fieldDistance(topo, fields[0]!.id, f.id)).toBeLessThan(Infinity);
    const keys = new Set(fields.map((f) => axialKey(f)));
    expect(keys.size).toBe(30);
    for (const [a, b] of routes!) {
      for (const [c, d] of routes!) {
        if (a === c || a === d || b === c || b === d) continue;
        expect(segmentsCross(byId.get(a)!, byId.get(b)!, byId.get(c)!, byId.get(d)!), `${a}-${b} × ${c}-${d}`).toBe(false);
      }
    }
  });

  it("gives the same map for the same key", () => {
    expect(generateMap(params(), 4, mode)).toEqual(generateMap(params(), 4, mode));
  });

  it("stores the routes in the game and shows players the routes they know", () => {
    const s = createGame({ mode, settings: settings({ fogOfWar: true }, { seed: 99, hexCount: 30 }), players: PLAYERS.slice(0, 2) });
    expect(s.routes!.length).toBeGreaterThan(0);
    const view = projectFor(s, mode, "A");
    const known = new Set(view.fields.filter((f) => f.terrain !== "unknown").map((f) => f.id));
    expect(view.routes.length).toBeGreaterThan(0);
    for (const [a, b] of view.routes) expect(known.has(a) && known.has(b)).toBe(true);
    expect(projectFor(s, mode, "host").routes).toHaveLength(s.routes!.length);
  });

  it("keeps hex maps without routes", () => {
    const s = createGame({ mode: crowns(), settings: settings(), players: PLAYERS.slice(0, 2) });
    expect(s.routes).toBeUndefined();
    expect(projectFor(s, crowns(), "A").routes).toEqual([]);
  });
});

describe("map weights by position", () => {
  it("keeps Crowns and Blades keys valid", () => {
    const p: MapParams = { seed: 5, hexCount: 40, rivers: 1, ruins: true, camps: false, weights: { plains: 30, forest: 15, jungle: 5, swamp: 7, desert: 8, quicksand: 2, mountains: 10, high_mountains: 4, ruins: 4 } };
    expect(decodeMapKey(encodeMapKey(p))).toEqual(p);
  });

  // 0.11.0: this key's start in the corner was boxed in by a river; it now gets a ford (one field differs).
  it("generates the same Crowns and Blades map as 0.11.0 for the same key", () => {
    const m = generateMap(decodeMapKey("MAP-2000F-9MGY3-HWYAE-G4M88"), 3, crowns());
    const text = m.fields.map((f) => `${f.id}:${f.terrain}:${f.camp ? 1 : 0}`).join(",") + "|" + m.spawns.join(",");
    expect(m.routes).toBeUndefined();
    expect(createHash("sha256").update(text).digest("hex")).toBe("dabe3d113770f8d4ce9e731f9133a8cf8549ab0ac5b279c712929502d20d632c");
  });

  it("maps another mode's weights onto the same nine slots", () => {
    const keys = ["agri", "industry", "hive"];
    const p: MapParams = { seed: 9, hexCount: 30, rivers: 2, ruins: false, camps: true, weights: { agri: 10, industry: 20, hive: 3 } };
    const key = encodeMapKey(p, keys);
    expect(decodeMapKey(key, keys)).toEqual(p);
    expect(decodeMapKey(key).weights.plains).toBe(10);
  });
});
