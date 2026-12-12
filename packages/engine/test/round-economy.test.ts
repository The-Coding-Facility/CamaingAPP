import { describe, expect, it } from "vitest";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

/** A: capital at 0,0, settlement at 1,0; B owns 3,0 (so it is still in the game). Round and population configurable. */
function game(opts: { round?: number; pop?: number; food?: number; build?: (s: GameState) => void } = {}): GameState {
  const s = migrateState(fixtureGame({ round: opts.round ?? 1 }), mode);
  s.forces = {}; // armies take population; these tests look at buildings only
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["1,0"]!.ownerId = "A";
  s.fields["1,0"]!.buildings = [{ id: "set1", typeId: "settlement", extensions: [] }];
  s.fields["3,0"]!.ownerId = "B";
  Object.assign(s.players.A!.resources, { population: opts.pop ?? 20, food: opts.food ?? 200, gold: 500, research_points: 0 });
  opts.build?.(s);
  return s;
}
const next = (s: GameState, m = mode) => endRound(s, m).state;
/** 0.9.0: the capital gives 25 food per round. */
const CF = 25;
const farm = (s: GameState, ext: string[] = []) => s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: ext });

describe("economy round pipeline", () => {
  it("feeds the population and the settlement and adds capital research", () => {
    const s = next(game({ round: 4 })); // summer: no growth timer shortcut, no harvest
    expect(s.players.A!.resources.food).toBe(200 - 20 - 10 + CF);
    expect(s.players.A!.resources.research_points).toBe(20);
  });

  it("harvests farms only in the first autumn round", () => {
    const spring = next(game({ round: 1, build: (st) => farm(st) }));
    expect(spring.players.A!.resources.food).toBe(200 - 20 - 10 + CF);
    const autumn = next(game({ round: 7, build: (st) => farm(st) }));
    expect(autumn.players.A!.resources.food).toBe(200 + 60 - 20 - 10 + CF);
    const windmill = next(game({ round: 7, build: (st) => farm(st, ["windmill"]) }));
    expect(windmill.players.A!.resources.food).toBe(200 + 75 - 20 - 10 + CF);
    const later = next(game({ round: 8, build: (st) => farm(st) }));
    expect(later.players.A!.resources.food).toBe(200 - 20 - 10 + CF);
  });

  it("adds the weather of the year to the next harvest", () => {
    let s = game({ round: 6, build: (st) => { farm(st); st.weather.current = "rain"; } });
    s = next(s);
    s.weather.current = "calm";
    const food = s.players.A!.resources.food!;
    expect(next(s).players.A!.resources.food).toBe(food + 60 + 1 - 20 - 10 + CF);
    let dry = game({ round: 6, build: (st) => { farm(st); st.weather.current = "sandstorm"; } });
    dry = next(dry);
    dry.weather.current = "calm";
    const before = dry.players.A!.resources.food!;
    expect(next(dry).players.A!.resources.food).toBe(before + 60 - 5 - 20 - 10 + CF);
  });

  it("only works a building whose inputs are in stock", () => {
    const smith = (st: GameState) => st.fields["1,0"]!.buildings.push({ id: "sm", typeId: "smithy", extensions: [] });
    const empty = next(game({ round: 4, build: (st) => { smith(st); Object.assign(st.players.A!.resources, { wood: 0, iron_ore: 10, iron: 0 }); } }));
    expect(empty.players.A!.resources).toMatchObject({ iron_ore: 10, iron: 0, wood: 0 });
    const full = next(game({ round: 4, build: (st) => { smith(st); Object.assign(st.players.A!.resources, { wood: 5, iron_ore: 10, iron: 0 }); } }));
    expect(full.players.A!.resources).toMatchObject({ wood: 4, iron_ore: 7, iron: 3 });
  });

  it("shrinks a hungry population and later costs gold", () => {
    // Without the capital's food (0.9.0), so the realm keeps starving.
    const hungry = structuredClone(mode);
    hungry.rules.economy.capitalFoodPerRound = 0;
    let s = game({ round: 4, food: 0, pop: 20 });
    s = next(s, hungry);
    expect(s.players.A!.resources).toMatchObject({ food: 0, population: 19 });
    expect(s.players.A!.starvingRounds).toBe(1);
    for (let i = 0; i < 4; i++) s = next(s, hungry);
    expect(s.players.A!.starvingRounds).toBe(5);
    const goldBefore = s.players.A!.resources.gold!;
    const headGold = s.players.A!.resources.population! * mode.rules.economy.goldPerPopulation; // 0.8.0 income
    s = next(s, hungry);
    expect(s.players.A!.resources.gold).toBe(goldBefore + headGold - 20 * Math.ceil(s.players.A!.resources.population! / 10 + 0.0001));
    expect(s.players.A!.resources.food).toBe(0);
  });

  it("grows by one every second round below the cap and every round in spring", () => {
    let s = game({ round: 4, pop: 20 });
    s = next(s);
    expect(s.players.A!.resources.population).toBe(20);
    s = next(s);
    expect(s.players.A!.resources.population).toBe(21);
    const spring = next(game({ round: 1, pop: 20 }));
    expect(spring.players.A!.resources.population).toBe(21);
    const full = next(next(game({ round: 4, pop: 35 })));
    expect(full.players.A!.resources.population).toBe(35);
  });

  it("drops the population to the cap when housing is lost", () => {
    const s = next(game({ round: 4, pop: 50 }));
    expect(s.players.A!.resources.population).toBe(35);
  });

  it("finishes construction, extensions, research and capital upgrades at the right time", () => {
    let s = game({
      round: 4,
      build: (st) => {
        st.fields["1,0"]!.buildings.push({ id: "f1", typeId: "farm", extensions: [], roundsLeft: 2, pendingExtensions: [] });
        st.fields["1,0"]!.buildings[0]!.pendingExtensions = [{ id: "housing", roundsLeft: 1 }];
        st.players.A!.research.pending = ["f1_e"];
        st.players.A!.capitalUpgrade = { level: "castle", roundsLeft: 1 };
      },
    });
    s = next(s);
    const field = s.fields["1,0"]!;
    expect(field.buildings.find((b) => b.id === "f1")!.roundsLeft).toBe(1);
    expect(field.buildings[0]!.extensions).toEqual(["housing"]);
    expect(s.players.A!.research).toEqual({ done: ["f1_e"], pending: [] });
    expect(s.fields["0,0"]!.buildings[0]!.level).toBe("castle");
    expect(s.players.A!.capitalUpgrade).toBeUndefined();
    s = next(s);
    expect(s.fields["1,0"]!.buildings.find((b) => b.id === "f1")!.roundsLeft).toBeUndefined();
    expect(s.log.some((e) => e.kind === "constructionDone" && e.visibleTo !== "all" && e.visibleTo.includes("A"))).toBe(true);
  });

  it("caps prestige at 200 and lets market prices drift 10 % back toward the start", () => {
    const s0 = game({ round: 4, build: (st) => { st.players.A!.resources.prestige = 200; st.market.wood = 18; } });
    const s = next(s0);
    expect(s.players.A!.resources.prestige).toBe(200);
    expect(s.market.wood).toBeCloseTo(18 - (18 - 8) * 0.1, 9);
  });
});
