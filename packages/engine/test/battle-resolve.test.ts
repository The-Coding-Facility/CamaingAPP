import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import { RuleError } from "../src/errors.js";
import { applyHostCommand, type HostCommand } from "../src/host-commands.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState, Outcome, Soldier } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();
const run = (s: GameState, pid: string, cmd: Command) => applyCommand(s, mode, pid, cmd).state;
const host = (s: GameState, cmd: HostCommand) => applyHostCommand(s, mode, cmd).state;
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as RuleError).code;
  }
  return null;
};
const soldier = (id: string, kind: Soldier["kind"] = "unit", points = 100): Soldier => ({ id, kind, name: id, typeId: "infantry", models: 10, points, equipment: [], skills: [], wounds: [] });

/** A (from 1,0) attacks B's field 2,0 where b1 stands. Both forces: one character and two units. */
function battleGame(prepare?: (s: GameState) => void): GameState {
  let s = migrateState(fixtureGame({ ap: 20, round: 4 }), mode);
  s.fields["2,0"]!.ownerId = "B";
  s.fields["2,0"]!.buildings = [{ id: "farmB", typeId: "farm", extensions: [] }];
  s.forces.a1!.soldiers = [soldier("aC", "character", 100), soldier("aU1"), soldier("aU2")];
  s.forces.b1!.soldiers = [soldier("bC", "character", 100), soldier("bU1"), soldier("bU2")];
  s.forces.b1!.fieldId = "2,0";
  s.forces.a1!.fieldId = "1,0";
  for (const p of ["A", "B"]) Object.assign(s.players[p]!.resources, { population: 30, food: 500, gold: 100, prestige: 10, plunder: 0 });
  // Capitals keep the population cap up when the round ends.
  s.fields["-3,0"]!.ownerId = "A";
  s.fields["-3,0"]!.buildings = [{ id: "capA", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["3,-3"]!.ownerId = "B";
  s.fields["3,-3"]!.buildings = [{ id: "capB", typeId: "capital", level: "fortified_city", extensions: [] }];
  prepare?.(s);
  s = run(s, "A", { type: "planMove", forceId: "a1", to: "2,0" });
  return endRound(s, mode).state;
}
const bid = (s: GameState) => s.battles[0]!.id;
const report = (s: GameState, pid: string, winner: string, outcomes: Record<string, Outcome> = {}) => run(s, pid, { type: "reportBattle", battleId: bid(s), winner, outcomes });

describe("results", () => {
  it("decides when both reports agree and waits for the host when they do not", () => {
    let s = battleGame();
    s = report(s, "A", "A");
    expect(s.battles[0]!.status).toBe("open");
    const mismatch = report(s, "B", "B");
    expect(mismatch.battles[0]!.status).toBe("open");
    const fixed = host(mismatch, { type: "decideBattle", battleId: bid(s), winner: "A", outcomes: {} });
    expect(fixed.battles[0]!.status).toBe("decided");
    s = report(s, "B", "A");
    expect(s.battles[0]!.result!.winner).toBe("A");
  });

  it("lets the defender retreat for free and charges the attacker 1 AP", () => {
    const s = battleGame((st) => { st.players.A!.ap = 5; st.players.B!.ap = 5; });
    const atk = run(s, "A", { type: "retreat", battleId: bid(s) });
    expect(atk.players.A!.ap).toBe(s.players.A!.ap - 1);
    expect(atk.battles[0]!.status).toBe("resolved");
    expect(atk.forces.a1!.fieldId).toBe("1,0");
    const def = run(s, "B", { type: "retreat", battleId: bid(s) });
    expect(def.players.B!.ap).toBe(s.players.B!.ap);
    expect(def.forces.b1!.fieldId).not.toBe("2,0");
    expect(def.battles[0]!.result!.winner).toBe("A");
  });
});

describe("dice and injuries", () => {
  it("rolls fates: D3 1 nothing, 2D6 2 dead, 2D6 4 an eye injury; units by D6", () => {
    let s = battleGame();
    const outcomes: Record<string, Outcome> = { bC: "fallen", bU1: "destroyed", bU2: "destroyed", aC: "fallen" };
    s = host(s, { type: "decideBattle", battleId: bid(s), winner: "A", outcomes });
    expect(Object.keys(s.battles[0]!.fates).sort()).toEqual(["aC", "bC", "bU1", "bU2"]);
    s = run(s, "A", { type: "rollFate", battleId: bid(s), soldierId: "aC", value: 3 });
    s = run(s, "A", { type: "rollFate", battleId: bid(s), soldierId: "aC", value: 4 });
    s = run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bC", value: 2 });
    s = run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bC", value: 2 });
    s = run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU1", value: 1 });
    s = run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU2", value: 4 });
    s = run(s, "A", { type: "battleChoice", battleId: bid(s), choice: "takeOver" });
    expect(s.battles[0]!.status).toBe("resolved");
    const aC = s.forces.a1!.soldiers.find((x) => x.id === "aC")!;
    expect(aC.wounds).toEqual([{ text: "2d6:4", roll: 4, roundsLeft: 3 }]);
    const b = Object.values(s.forces).flatMap((f) => f.soldiers);
    expect(b.find((x) => x.id === "bC")).toBeUndefined();
    expect(b.find((x) => x.id === "bU1")).toBeUndefined();
    expect(b.find((x) => x.id === "bU2")).toMatchObject({ models: 5, unavailableRounds: 2, outSince: 4 });
    const later = endRound(s, mode).state;
    expect(Object.values(later.forces).flatMap((f) => f.soldiers).find((x) => x.id === "bU2")!.unavailableRounds).toBe(2);
  });

  it("rolls on the server when no value is given and refuses manual values when locked", () => {
    let s = battleGame();
    s = host(s, { type: "decideBattle", battleId: bid(s), winner: "A", outcomes: { bU1: "destroyed" } });
    const rolled = run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU1" });
    const v = rolled.battles[0]!.fates.bU1!.first!;
    expect(v).toBeGreaterThanOrEqual(1);
    expect(v).toBeLessThanOrEqual(6);
    expect(run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU1" }).battles[0]!.fates.bU1!.first).toBe(v);
    const locked = structuredClone(s);
    locked.settings.lockManualDice = true;
    expect(code(() => run(locked, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU1", value: 6 }))).toBe("MANUAL_DICE_LOCKED");
    expect(code(() => run(s, "B", { type: "rollFate", battleId: bid(s), soldierId: "bU1", value: 7 }))).toBe("BAD_ROLL");
    expect(code(() => run(s, "A", { type: "rollFate", battleId: bid(s), soldierId: "bU1", value: 6 }))).toBe("NOT_YOUR_SOLDIER");
  });
});

describe("rewards and the field", () => {
  const decided = (winner: string, outcomes: Record<string, Outcome>, prepare?: (s: GameState) => void) => {
    let s = battleGame(prepare);
    s = host(s, { type: "decideBattle", battleId: bid(s), winner, outcomes });
    for (const id of Object.keys(s.battles[0]!.fates)) {
      const owner = Object.values(s.forces).find((f) => f.soldiers.some((x) => x.id === id))!.ownerId;
      s = run(s, owner, { type: "rollFate", battleId: bid(s), soldierId: id, value: 1 });
    }
    return s;
  };

  it("pays 10 gold per destroyed enemy unit to both sides, the winner 10 gold, 5 prestige and plunder", () => {
    let s = decided("A", { bU1: "destroyed", bU2: "destroyed", aU1: "destroyed" });
    s = run(s, "A", { type: "battleChoice", battleId: bid(s), choice: "takeOver" });
    expect(s.players.A!.resources.gold).toBe(100 + 20 + 10);
    expect(s.players.B!.resources.gold).toBe(100 + 10);
    expect(s.players.A!.resources.prestige).toBe(15);
    expect(s.players.A!.resources.plunder).toBe(20);
  });

  it("doubles plunder for the faction that plunders twice", () => {
    let s = decided("A", { bU1: "destroyed" }, (st) => { st.players.A!.factionId = "orcs"; });
    s = run(s, "A", { type: "battleChoice", battleId: bid(s), choice: "takeOver" });
    expect(s.players.A!.resources.plunder).toBe(20);
  });

  it("takes over (owner gone, control 0) or plunders (buildings gone, +25 % of their cost)", () => {
    const won = decided("A", {});
    const taken = run(won, "A", { type: "battleChoice", battleId: bid(won), choice: "takeOver" });
    expect(taken.fields["2,0"]).toMatchObject({ ownerId: null, controlBy: { A: 0 } });
    expect(taken.forces.a1!.fieldId).toBe("2,0");
    expect(taken.forces.b1!.fieldId).not.toBe("2,0");
    const plundered = run(won, "A", { type: "battleChoice", battleId: bid(won), choice: "plunder" });
    expect(plundered.fields["2,0"]!.buildings).toEqual([]);
    const farmCost = Object.values(mode.buildings.farm!.cost).reduce((a, b) => a + b, 0);
    expect(plundered.players.A!.resources.plunder).toBe(Math.floor(farmCost * 0.25));
    expect(code(() => run(won, "B", { type: "battleChoice", battleId: bid(won), choice: "plunder" }))).toBe("NOT_THE_WINNER");
  });

  it("keeps a beaten attacker where it came from", () => {
    const s = decided("B", {});
    expect(s.battles[0]!.status).toBe("resolved");
    expect(s.forces.a1!.fieldId).toBe("1,0");
    expect(s.fields["2,0"]!.ownerId).toBe("B");
  });

  it("offers a merchant to the winner of a big battle", () => {
    let s = decided("A", {}, (st) => { st.settings.merchantThreshold = 300; });
    s = run(s, "A", { type: "battleChoice", battleId: bid(s), choice: "takeOver" });
    expect(s.merchants).toHaveLength(1);
    expect(s.merchants[0]).toMatchObject({ playerId: "A", expiresRound: 5 });
    const small = decided("A", {});
    expect(run(small, "A", { type: "battleChoice", battleId: bid(small), choice: "takeOver" }).merchants).toHaveLength(0);
  });

  it("brings no merchant when the mode has none (0.11.0)", () => {
    const off = { ...mode, merchants: { ...mode.merchants, enabled: false } };
    const s = decided("A", {}, (st) => { st.settings.merchantThreshold = 300; });
    expect(applyCommand(s, off, "A", { type: "battleChoice", battleId: bid(s), choice: "takeOver" }).state.merchants).toHaveLength(0);
  });

  it("finishes the round once every battle is resolved", () => {
    let s = decided("B", {});
    s = endRound(s, mode).state;
    expect(s.round).toBe(5);
  });
});

describe("host commands", () => {
  it("edits and removes soldiers and tells the owner", () => {
    const s = migrateState(fixtureGame(), mode);
    const sid = s.forces.a1!.soldiers[1]!.id;
    const res = applyHostCommand(s, mode, { type: "editSoldier", forceId: "a1", soldierId: sid, patch: { name: "Iron Guard", models: 12, notes: "Veterans" } });
    expect(res.state.forces.a1!.soldiers[1]).toMatchObject({ name: "Iron Guard", models: 12, notes: "Veterans" });
    expect(res.events[0]).toMatchObject({ kind: "soldierEdited", visibleTo: ["A"] });
    const removed = host(res.state, { type: "removeSoldier", forceId: "a1", soldierId: sid });
    expect(removed.forces.a1!.soldiers.find((x) => x.id === sid)).toBeUndefined();
  });

  it("keeps player commands to battles during the intermission", () => {
    const s = battleGame();
    expect(code(() => run(s, "A", { type: "research", nodeId: "f1_a" }))).toBe("PHASE");
  });
});
