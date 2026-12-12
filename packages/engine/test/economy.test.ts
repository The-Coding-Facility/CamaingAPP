import { describe, expect, it } from "vitest";
import { economyOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { migrateState } from "../src/migrate.js";
import type { GameState } from "../src/types.js";
import { PLAYERS, crowns, fixtureGame, settings } from "./helpers.js";

/** Player A owns 0,0 (capital) and 1,0 (settlement), with buildings placed directly. */
function owned(build: (s: GameState) => void = () => undefined): GameState {
  const s = migrateState(fixtureGame(), crowns());
  s.forces = {}; // armies take population; these tests look at buildings only
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["1,0"]!.ownerId = "A";
  s.fields["1,0"]!.buildings = [{ id: "set1", typeId: "settlement", extensions: [] }];
  build(s);
  return s;
}

describe("economy calculator", () => {
  it("starts a new game with population, food, research income and market prices", () => {
    const mode = crowns();
    const s = createGame({ mode, settings: settings({ playerCount: 2 }), players: PLAYERS.slice(0, 2) });
    expect(s.version).toBe(7);
    expect(s.market.food).toBe(10);
    expect(s.players.A!.research).toEqual({ done: [], pending: [] });
    const capital = Object.values(s.fields).find((f) => f.ownerId === "A")!.buildings[0]!;
    expect(capital.id).toMatch(/^b\d+$/);
    const e = economyOf(s, mode, "A");
    // Owner's call: no start army, 400 research points to start, the capital doubles its research.
    expect(e.population).toMatchObject({ total: 20, cap: 30, workers: 0, army: 0, idle: 20 });
    expect(s.players.A!.resources.research_points).toBe(400);
    expect(e.researchPerRound).toBe(20);
    expect(e.perRound.research_points!.net).toBe(20);
    expect(e.perRound.food!.net).toBe(25 - 20); // 0.9.0: 25 food from the capital
    expect(e.goldMax).toBe(5000);
  });

  it("adds 5 to the cap per settlement and charges its food upkeep", () => {
    const e = economyOf(owned(), crowns(), "A");
    expect(e.population.cap).toBe(35);
    expect(e.perRound.food!.out).toContainEqual(expect.objectContaining({ label: "settlement", fieldId: "1,0", amount: 10 }));
  });

  it("staffs a farm with 4 workers and forecasts its harvest", () => {
    const e = economyOf(owned((s) => s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: [] })), crowns(), "A");
    expect(e.population).toMatchObject({ workersNeeded: 4, workers: 4, idle: 16 });
    expect(e.harvest.food).toBe(60);
  });

  it("gives the windmill's +25 % to the farm output of its hex", () => {
    const e = economyOf(owned((s) => s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: ["windmill", "large_field"] })), crowns(), "A");
    expect(e.population.workersNeeded).toBe(4 + 1 + 2);
    expect(e.harvest.food).toBe(Math.floor((60 + 60) * 1.25));
  });

  it("produces nothing with a building that lacks workers", () => {
    const s = owned((st) => st.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: [] }));
    s.players.A!.resources.population = 3;
    const e = economyOf(s, crowns(), "A");
    expect(e.population).toMatchObject({ workersNeeded: 4, workers: 0, idle: 3 });
    expect(e.harvest.food ?? 0).toBe(0);
    expect(e.units.find((u) => u.instanceId === "farm1")).toMatchObject({ active: false, understaffed: true });
  });

  it("frees the workers of a building that is switched off", () => {
    const e = economyOf(owned((s) => s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: [], off: ["self"] })), crowns(), "A");
    expect(e.population.workers).toBe(0);
    expect(e.harvest.food ?? 0).toBe(0);
  });

  it("ignores buildings under construction", () => {
    const e = economyOf(owned((s) => s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: [], roundsLeft: 1 })), crowns(), "A");
    expect(e.population.workers).toBe(0);
  });

  it("migrates a v0.1 state without the new fields", () => {
    const old = fixtureGame();
    old.fields["0,0"]!.ownerId = "A";
    old.fields["0,0"]!.buildings = [{ typeId: "capital", level: "fortified_city", extensions: [] } as never];
    const s = migrateState(old, crowns());
    expect(s).not.toBe(old);
    expect(old.version).toBe(1);
    expect(s.version).toBe(7);
    expect(s.fields["0,0"]!.buildings[0]!.id).toMatch(/^b\d+$/);
    expect(s.players.A!).toMatchObject({ research: { done: [], pending: [] }, growthTimer: 0, starvingRounds: 0 });
    expect(s.players.A!.resources.population).toBe(20);
    expect(s.market.wood).toBe(8);
    expect(migrateState(s, crowns())).toBe(s);
  });
});
