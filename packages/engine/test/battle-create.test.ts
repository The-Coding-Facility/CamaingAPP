import { describe, expect, it } from "vitest";
import { forcePoints } from "../src/army.js";
import { battleInfo } from "../src/battle.js";
import { applyCommand } from "../src/commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import { RuleError } from "../src/errors.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState, Soldier } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();
const plan = (s: GameState, pid: string, forceId: string, to: string) => applyCommand(s, mode, pid, { type: "planMove", forceId, to }).state;
const soldier = (id: string, points: number, kind: Soldier["kind"] = "unit"): Soldier => ({ id, kind, name: id, typeId: "infantry", models: 10, points, equipment: [], skills: [], wounds: [] });

/** A at 0,0, B at 2,0; both own nothing unless a test says so. Round 4 (summer). */
function game(prepare?: (s: GameState) => void): GameState {
  const s = migrateState(fixtureGame({ ap: 20, round: 4 }), mode);
  s.forces.b1!.fieldId = "2,0";
  Object.assign(s.players.A!.resources, { population: 40, food: 500 });
  Object.assign(s.players.B!.resources, { population: 40, food: 500 });
  prepare?.(s);
  return s;
}

describe("battles from moves", () => {
  it("attacks a force on its owner's field: the mover attacks, the owner defends", () => {
    let s = game((st) => { st.fields["2,0"]!.ownerId = "B"; });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,0");
    const res = endRound(s, mode);
    const st = res.state;
    expect(st.phase).toBe("intermission");
    expect(st.round).toBe(4);
    expect(st.battles).toHaveLength(1);
    const b = st.battles[0]!;
    expect(b.fieldId).toBe("2,0");
    expect(b.sides.find((x) => x.playerId === "A")).toMatchObject({ role: "attacker", forceIds: ["a1"], from: { a1: "1,0" } });
    expect(b.sides.find((x) => x.playerId === "B")).toMatchObject({ role: "defender", forceIds: ["b1"] });
    expect(st.forces.a1!.fieldId).toBe("1,0");
    expect(st.lastAttacked["2,0"]).toBe(4);
    expect(res.events.some((e) => e.kind === "battle")).toBe(true);
  });

  it("brings the owner's forces within 3 fields (6 after a recent attack) to defend an empty field", () => {
    const setup = (st: GameState) => {
      for (const id of ["1,0", "2,0", "3,0", "3,-1", "3,-2", "3,-3"]) st.fields[id]!.ownerId = "B";
      st.forces.b1!.fieldId = "3,-3"; // 3 fields from 1,0? distance(1,0 → 3,-3) = 3
      st.forces.b2 = { id: "b2", ownerId: "B", name: "Far", fieldId: "-3,3", soldiers: [soldier("far", 50)], plannedPath: [], movesThisRound: 0, supply: {} };
    };
    let s = game(setup);
    s = plan(s, "A", "a1", "1,0");
    let b = endRound(s, mode).state.battles[0]!;
    expect(b.sides.find((x) => x.playerId === "B")!.forceIds).toEqual(["b1"]);
    let t = game((st) => { setup(st); st.fields["-3,3"]!.ownerId = "B"; st.fields["-2,2"]!.ownerId = "B"; st.lastAttacked["1,0"] = 2; });
    t = plan(t, "A", "a1", "1,0");
    b = endRound(t, mode).state.battles[0]!;
    expect(b.sides.find((x) => x.playerId === "B")!.forceIds.sort()).toEqual(["b1", "b2"]);
  });

  it("lets an attack on an undefended enemy field still be a battle", () => {
    let s = game((st) => { st.fields["1,0"]!.ownerId = "B"; st.forces.b1!.fieldId = "-3,0"; });
    s = plan(s, "A", "a1", "1,0");
    const b = endRound(s, mode).state.battles[0]!;
    expect(b.sides.find((x) => x.playerId === "B")).toMatchObject({ role: "defender", forceIds: [], points: 0 });
  });

  it("on a neutral field the side with fewer points defends; with three players the smallest", () => {
    let s = game((st) => { st.forces.b1!.soldiers = [soldier("big", 1000)]; });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "B", "b1", "1,0");
    let b = endRound(s, mode).state.battles[0]!;
    expect(b.fieldId).toBe("1,0");
    expect(b.sides.find((x) => x.playerId === "A")!.role).toBe("defender");
    expect(b.sides.find((x) => x.playerId === "B")).toMatchObject({ role: "attacker", from: { b1: "2,0" } });

    let t = game((st) => {
      st.players.C = { ...structuredClone(st.players.A!), id: "C", name: "Cleo", factionId: "dwarfs" };
      st.forces.c1 = { id: "c1", ownerId: "C", name: "Tiny", fieldId: "1,0", soldiers: [soldier("tiny", 10)], plannedPath: [], movesThisRound: 0, supply: {} };
    });
    t = plan(t, "A", "a1", "1,0");
    t = plan(t, "B", "b1", "1,0");
    b = endRound(t, mode).state.battles[0]!;
    expect(b.sides.map((x) => [x.playerId, x.role]).sort()).toEqual([["A", "attacker"], ["B", "attacker"], ["C", "defender"]]);
  });

  it("on a neutral field the force already there defends, even when it is bigger (0.10.0)", () => {
    let s = game((st) => { st.forces.b1!.fieldId = "1,0"; st.forces.b1!.soldiers = [soldier("big", 1000)]; });
    s = plan(s, "A", "a1", "1,0");
    const b = endRound(s, mode).state.battles[0]!;
    expect(b.sides.find((x) => x.playerId === "B")).toMatchObject({ role: "defender", forceIds: ["b1"], from: {} });
    expect(b.sides.find((x) => x.playerId === "A")!.role).toBe("attacker");
  });

  it("lets a defender that marched in and won take the field (0.10.0)", () => {
    let s = game((st) => { st.forces.b1!.soldiers = [soldier("big", 1000)]; });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "B", "b1", "1,0");
    s = endRound(s, mode).state;
    const battle = s.battles[0]!;
    expect(battle.sides.find((x) => x.playerId === "A")!.role).toBe("defender");
    s = applyHostCommand(s, mode, { type: "decideBattle", battleId: battle.id, winner: "A", outcomes: {} }).state;
    expect(s.forces.a1!.fieldId).toBe("1,0");
    expect(s.forces.b1!.fieldId).toBe("2,0");
  });

  it("never puts allied realms that arrive together on opposite sides (0.10.0)", () => {
    let s = game((st) => {
      st.players.C = { ...structuredClone(st.players.A!), id: "C", name: "Cleo", factionId: "dwarfs" };
      st.forces.c1 = { id: "c1", ownerId: "C", name: "Friends", fieldId: "0,1", soldiers: [soldier("ally", 500)], plannedPath: [], movesThisRound: 0, supply: {} };
      st.forces.b1!.soldiers = [soldier("big", 1000)];
      st.diplomacy.treaties.push({ id: "t1", kind: "alliance", parties: ["A", "C"], since: 1, endsRound: null });
    });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "B", "b1", "1,0");
    s = plan(s, "C", "c1", "1,0");
    const b = endRound(s, mode).state.battles[0]!;
    const roles = Object.fromEntries(b.sides.map((x) => [x.playerId, x.role]));
    expect(roles.B).toBe("attacker");
    expect(roles.A === roles.C || roles.C === undefined).toBe(true);
    expect(roles.A).toBe("defender");
  });

  it("fights a neutral force when a camp is attacked", () => {
    let s = game((st) => { st.fields["1,0"]!.camp = true; });
    s = plan(s, "A", "a1", "1,0");
    const b = endRound(s, mode).state.battles[0]!;
    expect(b.neutralPoints).toBe(400);
    expect(b.sides).toEqual(expect.arrayContaining([expect.objectContaining({ playerId: "neutral", role: "defender", points: 400 })]));
  });

  it("still applies peaceful moves and pauses the round until every battle is resolved", () => {
    let s = game((st) => {
      st.fields["2,0"]!.ownerId = "B";
      st.forces.a2 = { id: "a2", ownerId: "A", name: "Scouts", fieldId: "0,0", soldiers: [soldier("scout", 20)], plannedPath: [], movesThisRound: 0, supply: {} };
    });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,0");
    s = plan(s, "A", "a2", "-1,0");
    const st = endRound(s, mode).state;
    expect(st.forces.a2!.fieldId).toBe("-1,0");
    expect(st.players.A!.resources.food).toBe(500);
    try {
      endRound(st, mode);
      throw new Error("no error");
    } catch (e) {
      expect((e as RuleError).code).toBe("BATTLES_OPEN");
    }
    const done = structuredClone(st);
    done.battles[0]!.status = "resolved";
    const next = endRound(done, mode).state;
    expect(next.round).toBe(5);
    expect(next.phase).toBe("orders");
    expect(next.players.A!.resources.food).toBeLessThan(500);
    expect(next.battles).toEqual([]);
  });
});

describe("battle info", () => {
  it("sizes the battlefield by total points", () => {
    let s = game((st) => { st.fields["2,0"]!.ownerId = "B"; st.forces.b1!.soldiers.push(soldier("extra", 100)); });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,0");
    const st = endRound(s, mode).state;
    const info = battleInfo(st, mode, st.battles[0]!);
    expect(info.totalPoints).toBe(forcePoints(st.forces.a1!) + forcePoints(st.forces.b1!));
    expect(info.size).toBe("30x44");
    expect(info.terrainPieces).toBe(4);
  });

  it("adds palisades for the defender, faction bonus for the attacker and the hunger penalty", () => {
    let s = game((st) => {
      st.fields["2,0"]!.ownerId = "B";
      st.fields["2,0"]!.buildings = [{ id: "op", typeId: "outpost", extensions: ["palisades"] }];
      st.players.A!.factionId = "chaos_4";
      st.players.B!.starvingRounds = 1;
    });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,0");
    const st = endRound(s, mode).state;
    const info = battleInfo(st, mode, st.battles[0]!);
    expect(info.advantage.A).toMatchObject({ score: 1, net: 2 });
    expect(info.advantage.B).toMatchObject({ score: -1, net: -2 });
    expect(info.advantage.A!.texts).toHaveLength(2);
  });

  it("adds the terrain's advantage for attacker or defender", () => {
    let s = game((st) => { st.fields["2,0"]!.ownerId = "B"; st.fields["2,0"]!.terrain = "swamp"; });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,0");
    const st = endRound(s, mode).state;
    expect(battleInfo(st, mode, st.battles[0]!).advantage.B!.score).toBe(1);
  });
});
