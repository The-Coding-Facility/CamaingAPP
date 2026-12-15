import { describe, expect, it } from "vitest";
import { createGame } from "../src/game.js";
import { RuleError } from "../src/errors.js";
import { PLAYERS, armedCrowns, crowns, settings } from "./helpers.js";

const mode = crowns();

describe("createGame", () => {
  const game = createGame({ mode, settings: settings(), players: PLAYERS });

  it("gives every player an owned capital (fortified city) at a spawn", () => {
    for (const p of PLAYERS) {
      const capitals = Object.values(game.fields).filter((f) => f.ownerId === p.id && f.buildings.some((b) => b.typeId === "capital"));
      expect(capitals).toHaveLength(1);
      expect(capitals[0]!.buildings[0]).toMatchObject({ typeId: "capital", level: "fortified_city", extensions: [] });
      expect(capitals[0]!.controlBy[p.id]).toBe(100);
    }
  });
  it("starts with AP per round and the wizard's starting gold", () => {
    for (const p of PLAYERS) {
      expect(game.players[p.id]!.ap).toBe(3);
      expect(game.players[p.id]!.resources.gold).toBe(500);
      expect(game.players[p.id]!.resources.prestige).toBe(mode.resources.prestige!.start);
    }
  });
  it("starts every realm without an army: players recruit their first troops", () => {
    expect(Object.keys(game.forces)).toHaveLength(0);
  });
  it("places a mode's start forces at each capital", () => {
    const armed = armedCrowns();
    const g = createGame({ mode: armed, settings: settings(), players: PLAYERS });
    for (const p of PLAYERS) {
      const forces = Object.values(g.forces).filter((f) => f.ownerId === p.id);
      expect(forces).toHaveLength(armed.units.startForces.length);
      const capital = Object.values(g.fields).find((f) => f.ownerId === p.id)!;
      expect(forces[0]!.fieldId).toBe(capital.id);
      expect(forces[0]!.plannedPath).toEqual([]);
    }
  });
  it("opens round 1 in the orders phase with weather and a forecast", () => {
    expect(game.round).toBe(1);
    expect(game.phase).toBe("orders");
    expect(Object.keys(mode.weather)).toContain(game.weather.current);
    expect(Object.keys(mode.weather)).toContain(game.weather.next);
  });
  it("marks the start area as explored", () => {
    for (const p of PLAYERS) expect(game.players[p.id]!.explored.length).toBeGreaterThan(1);
  });
  it("needs a map key", () => {
    expect(() => createGame({ mode, settings: settings({ mapKey: "" }), players: PLAYERS })).toThrow(RuleError);
  });
  it("offers the wagon start only where the mode has one (0.10.0)", () => {
    expect(() => createGame({ mode, settings: settings({ startVariant: "wagon" }), players: PLAYERS })).not.toThrow();
    const noWagon = structuredClone(mode);
    noWagon.rules.start = { territory: 0 };
    try {
      createGame({ mode: noWagon, settings: settings({ startVariant: "wagon" }), players: PLAYERS });
      expect.unreachable();
    } catch (e) {
      expect((e as RuleError).code).toBe("START_VARIANT_UNAVAILABLE");
    }
  });
  it("is deterministic", () => {
    expect(createGame({ mode, settings: settings(), players: PLAYERS })).toEqual(game);
  });
});
