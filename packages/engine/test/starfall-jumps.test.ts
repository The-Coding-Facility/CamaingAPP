import { describe, expect, it } from "vitest";
import { capitalOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { encodeMapKey, weightKeys } from "../src/mapkey.js";
import { moveCost } from "../src/movement.js";
import { adjacentIds } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { settings, starfall } from "./helpers.js";

const mode = starfall();
const PLAYERS = [
  { id: "A", name: "Anna", factionId: "imperium_1", color: "#e8545b" },
  { id: "B", name: "Brand", factionId: "chaos_1", color: "#5b8fd1" },
];
function setup(movesThisRound: number) {
  const s = createGame({ mode, settings: { ...settings({ playerCount: 2 }), mapKey: encodeMapKey({ seed: 77, ...mode.mapgen.defaults, hexCount: 24 }, weightKeys(mode)) }, players: PLAYERS });
  s.weather.current = "clear";
  const home = capitalOf(s, "A")!.fieldId;
  const to = adjacentIds(s, home).find((id) => mode.terrain[s.fields[id]!.terrain]!.passable && !mode.terrain[s.fields[id]!.terrain]!.slowIfNotOwned)!;
  const force = { id: "f", ownerId: "A", fieldId: home, name: "F", soldiers: [], plannedPath: [], movesThisRound, supply: {} } as unknown as GameState["forces"][string];
  return { s, home, to, force };
}
const port = (s: GameState, fieldId: string, roundsLeft = 0) => s.fields[fieldId]!.buildings.push({ id: "port", typeId: "spaceport", extensions: [], ...(roundsLeft ? { roundsLeft } : {}) });

describe("spaceport jumps in Starfall (0.10.1)", () => {
  it("a jump from a planet with your spaceport costs 1 AP less", () => {
    const { s, home, to, force } = setup(1);
    expect(moveCost(s, mode, force, home, to)).toBe(2);
    port(s, home);
    expect(moveCost(s, mode, force, home, to)).toBe(1);
  });

  it("never makes a jump cheaper than 1 AP", () => {
    const { s, home, to, force } = setup(0);
    port(s, home);
    expect(moveCost(s, mode, force, home, to)).toBe(1);
  });

  it("gives nothing from someone else's spaceport or one still being built", () => {
    const a = setup(1);
    port(a.s, a.home, 1);
    expect(moveCost(a.s, mode, a.force, a.home, a.to)).toBe(2);
    const b = setup(1);
    port(b.s, b.home);
    b.s.fields[b.home]!.ownerId = "B";
    expect(moveCost(b.s, mode, b.force, b.home, b.to)).toBe(2);
  });

  it("knows no roads: a spaceport on both ends is not a road", () => {
    const { s, home, to, force } = setup(2);
    port(s, home);
    s.fields[to]!.ownerId = "A";
    s.fields[to]!.buildings.push({ id: "port2", typeId: "spaceport", extensions: [] });
    // Third jump: 3 AP, minus 1 from the spaceport where it starts — not the road price of 1.
    expect(moveCost(s, mode, force, home, to)).toBe(2);
  });
});
