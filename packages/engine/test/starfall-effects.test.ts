import { describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import { battleInfo } from "../src/battle.js";
import { applyCommand } from "../src/commands.js";
import { economyOf } from "../src/economy.js";
import { slotsOf } from "../src/economy-commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import { moveCost } from "../src/movement.js";
import { operationBlocker, realmMorale } from "../src/operations.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { Battle, GameState } from "../src/types.js";
import { visibleFieldIds } from "../src/vision.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

/** Crowns and Blades plus the 0.10.0 capabilities Starfall uses. */
function testMode(): ModeData {
  const m = structuredClone(crowns());
  const plain = { keywords: [], cost: {}, upkeep: {}, buildTime: 0, requires: null, extensions: {}, slot: false };
  m.buildings.beacon = { ...plain, name: { en: "Beacon", de: "Bake" }, effect: { road: true } } as never;
  m.buildings.spyhub = { ...plain, name: { en: "Spy hub", de: "Spionage" }, effect: { visionRange: 3 } } as never;
  m.buildings.shrine = { ...plain, name: { en: "Shrine", de: "Schrein" }, effect: { morale: 2 } } as never;
  m.terrain.plains!.outputBonusPct = { wood: 50 };
  m.terrain.plains!.populationCapBonus = 10;
  m.rules.morale = { perWin: 2, perLoss: -1, min: -10, max: 10, advantagePer: 5 };
  m.operations = {
    prospect: { name: { en: "Prospecting", de: "Erschließung" }, text: { en: "+1 slot", de: "+1 Platz" }, rounds: 2, cost: { ap: 1, gold: 100 }, oncePerField: true, result: { slots: 1 } },
    drive: { name: { en: "Drive", de: "Aufruf" }, text: { en: "+5 people", de: "+5 Leute" }, rounds: 1, cost: { ap: 1 }, result: { population: 5 } },
    hunt: { name: { en: "Hunt", de: "Suche" }, text: { en: "Maybe", de: "Vielleicht" }, rounds: 1, cost: { ap: 1 }, chance: { pct: 50, success: { morale: 3 }, failure: { resources: { research_points: 30 } } } },
    survey: { name: { en: "Survey", de: "Vermessung" }, text: { en: "See", de: "Sehen" }, rounds: 1, cost: { ap: 1 }, result: { reveal: { range: 3, rounds: 2 } } },
    dig: { name: { en: "Dig", de: "Graben" }, text: { en: "Ruins only", de: "Nur Ruinen" }, rounds: 1, cost: { ap: 1 }, terrain: ["ruins"], result: { resources: { research_points: 80 } } },
  } as never;
  return m;
}
const mode = testMode();
const act = (s: GameState, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, "A", cmd).state;
const next = (s: GameState) => endRound(s, mode).state;

describe("building and terrain effects (0.10.0)", () => {
  it("makes a field with a road building count as road", () => {
    const s = realmGame((st) => {
      st.fields["0,0"]!.buildings.push({ id: "bc1", typeId: "beacon", extensions: [] });
      st.fields["1,0"]!.buildings.push({ id: "bc2", typeId: "beacon", extensions: [] });
    });
    const f = { ...s.forces.a1!, movesThisRound: 1 };
    const paved = realmGame((st) => (st.fields["0,0"]!.road = st.fields["1,0"]!.road = true));
    expect(moveCost(s, mode, f, "0,0", "1,0")).toBe(moveCost(paved, mode, f, "0,0", "1,0"));
    expect(moveCost(s, mode, f, "0,0", "1,0")).toBeLessThan(moveCost(realmGame(), mode, f, "0,0", "1,0"));
    expect(projectFor(s, mode, "A").fields.find((x) => x.id === "0,0")!.road).toBe(true);
  });

  it("lets any building with a vision range see farther", () => {
    const s = realmGame((st) => {
      st.settings = { ...st.settings, fogOfWar: true };
      st.fields["0,0"]!.buildings.push({ id: "sp1", typeId: "spyhub", extensions: [] });
    });
    expect(visibleFieldIds(s, mode, "A").has("-3,0")).toBe(true);
  });

  it("raises output and population cap by planet type", () => {
    const base = economyOf(realmGame(), crowns(), "A");
    const e = economyOf(realmGame(), mode, "A");
    const wood = (x: typeof e) => x.perRound.wood!.in.reduce((t, f) => t + f.amount, 0);
    expect(wood(e)).toBe(Math.floor(wood(base) * 1.5));
    expect(e.population.cap).toBe(base.population.cap + 10 * Object.values(realmGame().fields).filter((f) => f.ownerId === "A" && f.terrain === "plains").length);
  });
});

describe("morale (0.10.0)", () => {
  it("adds up shrines and the battle record", () => {
    const s = realmGame((st) => {
      st.fields["0,0"]!.buildings.push({ id: "sh1", typeId: "shrine", extensions: [] });
      st.players.A!.moraleRecord = 3;
    });
    expect(realmMorale(s, mode, "A")).toBe(5);
    expect(realmMorale(s, crowns(), "A")).toBe(0);
  });

  it("gives tactical advantage per full 5 points and changes with wins and losses", () => {
    let s = realmGame((st) => {
      st.players.A!.moraleRecord = 10;
      st.battles.push({ id: "x1", round: st.round, fieldId: "2,0", sides: [{ playerId: "A", role: "attacker", forceIds: ["a1"], from: { a1: "1,0" }, points: 100 }, { playerId: "B", role: "defender", forceIds: ["b1"], from: {}, points: 100 }], reports: {}, fates: {}, status: "open" } as Battle);
    });
    const info = battleInfo(s, mode, s.battles[0]!);
    expect(info.advantage.A!.score - battleInfo(s, crowns(), s.battles[0]!).advantage.A!.score).toBe(2);
    s = applyHostCommand(s, mode, { type: "decideBattle", battleId: "x1", winner: "A", outcomes: {} }).state;
    expect(s.players.A!.moraleRecord).toBe(10);
    expect(s.players.B!.moraleRecord).toBe(-1);
  });
});

describe("operations (0.10.0)", () => {
  it("costs AP and resources and pays out after its rounds", () => {
    let s = realmGame();
    const ap = s.players.A!.ap;
    s = act(s, { type: "startOperation", fieldId: "1,0", operationId: "prospect" });
    expect(s.players.A!.ap).toBe(ap - 1);
    expect(s.players.A!.resources.gold).toBe(900);
    expect(s.operations).toEqual([expect.objectContaining({ playerId: "A", fieldId: "1,0", operationId: "prospect", roundsLeft: 2 })]);
    const before = slotsOf(s, mode, "1,0").total;
    s = next(s);
    expect(slotsOf(s, mode, "1,0").total).toBe(before);
    s = next(s);
    expect(slotsOf(s, mode, "1,0").total).toBe(before + 1);
    expect(s.operations).toEqual([]);
    expect(s.log.some((e) => e.kind === "operationDone" && e.data.operationId === "prospect")).toBe(true);
    expect(operationBlocker(s, mode, "A", "1,0", "prospect")).toBe("ALREADY_DONE");
  });

  it("runs one operation per field, on own fields, where the planet type allows it", () => {
    const s = act(realmGame(), { type: "startOperation", fieldId: "1,0", operationId: "drive" });
    expect(operationBlocker(s, mode, "A", "1,0", "hunt")).toBe("BUSY");
    expect(operationBlocker(s, mode, "A", "3,0", "drive")).toBe("NOT_YOUR_FIELD");
    expect(operationBlocker(s, mode, "A", "0,0", "dig")).toBe("WRONG_TERRAIN");
    expect(operationBlocker(realmGame((st) => (st.players.A!.ap = 0)), mode, "A", "0,0", "drive")).toBe("NOT_ENOUGH_AP");
    expect(() => act(s, { type: "startOperation", fieldId: "1,0", operationId: "hunt" })).toThrow(expect.objectContaining({ code: "BUSY" }));
  });

  it("pays population, morale or research by chance, and reveals land", () => {
    let s = act(realmGame(), { type: "startOperation", fieldId: "1,0", operationId: "drive" });
    const pop = s.players.A!.resources.population!;
    s = next(s);
    expect(s.players.A!.resources.population).toBeGreaterThanOrEqual(pop + 5 - 1);
    const outcomes = new Set<string>();
    for (let seed = 1; seed < 40 && outcomes.size < 2; seed++) {
      let h = realmGame((st) => (st.rng = { seed: seed * 7919, n: 0 }));
      const rp = h.players.A!.resources.research_points ?? 0;
      h = next(act(h, { type: "startOperation", fieldId: "1,0", operationId: "hunt" }));
      outcomes.add(h.players.A!.moraleRecord === 3 ? "relic" : (h.players.A!.resources.research_points ?? 0) >= rp + 30 ? "research" : "none");
    }
    expect([...outcomes].sort()).toEqual(["relic", "research"]);
    let v = realmGame((st) => (st.settings = { ...st.settings, fogOfWar: true }));
    expect(visibleFieldIds(v, mode, "A").has("-3,0")).toBe(false);
    v = next(act(v, { type: "startOperation", fieldId: "0,0", operationId: "survey" }));
    expect(visibleFieldIds(v, mode, "A").has("-3,0")).toBe(true);
    expect(projectFor(v, mode, "A").me!.operations).toEqual([]);
  });
});
