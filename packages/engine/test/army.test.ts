import { describe, expect, it } from "vitest";
import { armyPopulation, forcePoints, forceShape, soldierPopulation, traitEffect, unitLimits } from "../src/army.js";
import { economyOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState, Soldier } from "../src/types.js";
import { PLAYERS, armedCrowns, crowns, fixtureGame, settings } from "./helpers.js";

const mode = crowns();
const soldier = (kind: Soldier["kind"], models = 1, extra: Partial<Soldier> = {}): Soldier => ({ id: `s${Math.random()}`, kind, name: "x", typeId: "infantry", models, points: 100, equipment: [], skills: [], wounds: [], ...extra });

/** A: capital at 0,0 and the v0.1 vanguard migrated; B owns nothing. */
function game(prepare?: (s: GameState) => void): GameState {
  const s = migrateState(fixtureGame({ round: 4 }), mode);
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }];
  Object.assign(s.players.A!.resources, { population: 20, food: 200 });
  prepare?.(s);
  return s;
}

describe("rosters", () => {
  it("migrates forces with counts into soldiers", () => {
    const s = game();
    expect(s.version).toBe(6);
    const a1 = s.forces.a1!;
    expect(a1.soldiers.map((x) => x.kind)).toEqual(["character", "unit", "unit"]);
    expect(new Set(a1.soldiers.map((x) => x.name)).size).toBe(3);
    expect(a1.supply).toEqual({});
    expect(s.recruitments).toEqual([]);
    expect(s.battles).toEqual([]);
    expect(s.players.A!.items).toEqual([]);
    expect((a1 as unknown as Record<string, unknown>).characters).toBeUndefined();
  });

  it("builds start forces from the mode's start rosters", () => {
    const armed = armedCrowns();
    const s = createGame({ mode: armed, settings: settings(), players: PLAYERS });
    const own = Object.values(s.forces).filter((f) => f.ownerId === PLAYERS[0]!.id);
    expect(own[0]!.soldiers.map((x) => x.name)).toEqual(armed.units.startForces[0]!.soldiers.map((x) => x.name));
    expect(own[0]!.soldiers.every((x) => x.id.startsWith("s"))).toBe(true);
  });

  it("costs population: 33 models 12, 5 models 4, a character 1", () => {
    expect(soldierPopulation(mode, soldier("unit", 33))).toBe(12);
    expect(soldierPopulation(mode, soldier("unit", 5))).toBe(4);
    expect(soldierPopulation(mode, soldier("character"))).toBe(1);
  });

  it("draws circles, triangles and squares", () => {
    expect(forceShape([soldier("unit")])).toBe("circle");
    expect(forceShape([soldier("character")])).toBe("circle");
    expect(forceShape([soldier("unit"), soldier("unit")])).toBe("triangle");
    expect(forceShape([soldier("character"), soldier("unit")])).toBe("square");
  });

  it("counts points of available soldiers only", () => {
    const s = game();
    s.forces.a1!.soldiers[1]!.unavailableRounds = 2;
    expect(forcePoints(s.forces.a1!, false)).toBe(forcePoints(s.forces.a1!, true) + s.forces.a1!.soldiers[1]!.points);
  });

  it("takes the army out of the people available for work", () => {
    const s = game();
    const army = armyPopulation(s, mode, "A");
    expect(army).toBe(1 + 4 + 4);
    const e = economyOf(s, mode, "A");
    expect(e.population.army).toBe(army);
    expect(e.population.idle).toBe(20 - army - e.population.workers);
  });

  it("removes units, never characters, when the army outgrows the population", () => {
    const s = game((st) => {
      st.players.A!.resources.population = 6;
      st.players.A!.resources.food = 1000;
    });
    const next = endRound(s, mode).state;
    expect(next.forces.a1!.soldiers.filter((x) => x.kind === "character")).toHaveLength(1);
    expect(armyPopulation(next, mode, "A")).toBeLessThanOrEqual(next.players.A!.resources.population!);
    expect(next.log.some((e) => e.kind === "unitDisbanded")).toBe(true);
  });

  it("counts unit limits from the mode and buildings", () => {
    const s = game();
    const limits = unitLimits(s, mode, "A");
    expect(limits.character).toEqual({ limit: 3, used: 1 });
    expect(limits.infantry).toEqual({ limit: 4, used: 2 });
    s.fields["1,0"]!.ownerId = "A";
    s.fields["1,0"]!.buildings = [{ id: "op", typeId: "outpost", extensions: ["drill_ground"] }];
    expect(unitLimits(s, mode, "A").infantry!.limit).toBe(6);
  });
});

describe("faction traits", () => {
  it("adds up effects of a player's faction", () => {
    const s = game((st) => { st.players.B!.factionId = "orcs"; });
    expect(traitEffect(s, mode, "B", "plunderMultiplier")).toBe(2);
    expect(traitEffect(s, mode, "A", "plunderMultiplier")).toBe(0);
  });

  it("lets a half-eating faction eat half and an undead faction nothing", () => {
    const half = game((st) => { st.players.A!.factionId = "chaos_1"; });
    expect(economyOf(half, mode, "A").foodForPopulation).toBe(10);
    const undead = game((st) => { st.players.A!.factionId = "undead_1"; });
    expect(economyOf(undead, mode, "A").foodForPopulation).toBe(0);
  });

  it("changes growth speed and production", () => {
    const dwarfs = game((st) => { st.players.A!.factionId = "dwarfs"; st.players.A!.resources.population = 10; st.players.A!.growthTimer = 1; });
    expect(endRound(dwarfs, mode).state.players.A!.resources.population).toBe(10);
    const humans = game((st) => { st.players.A!.resources.population = 10; st.players.A!.growthTimer = 1; });
    expect(endRound(humans, mode).state.players.A!.resources.population).toBe(11);
    const orcs = game((st) => {
      st.players.A!.factionId = "orcs";
      st.fields["1,0"]!.ownerId = "A";
      st.fields["1,0"]!.buildings = [{ id: "lc", typeId: "lumber_camp", extensions: [] }];
    });
    const human = game((st) => {
      st.fields["1,0"]!.ownerId = "A";
      st.fields["1,0"]!.buildings = [{ id: "lc", typeId: "lumber_camp", extensions: [] }];
    });
    const wood = (s: GameState) => economyOf(s, mode, "A").perRound.wood!.net;
    expect(wood(orcs)).toBe(Math.floor(wood(human) * 0.75));
  });
});
