import { describe, expect, it } from "vitest";
import { recruitRounds, recruitmentSites } from "../src/army-commands.js";
import { applyCommand, type Command } from "../src/commands.js";
import { RuleError } from "../src/errors.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

/** A: capital at 0,0 with the migrated vanguard a1 (captain + 2 units); plenty of gold and people. */
function game(prepare?: (s: GameState) => void): GameState {
  const s = migrateState(fixtureGame({ round: 4 }), mode);
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }];
  Object.assign(s.players.A!.resources, { population: 30, food: 500, gold: 2000 });
  prepare?.(s);
  return s;
}
const run = (s: GameState, cmd: Command) => applyCommand(s, mode, "A", cmd).state;
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as RuleError).code;
  }
  return null;
};
const unit = (name: string, points = 120, extra: Record<string, unknown> = {}) => ({ kind: "unit" as const, name, typeId: "infantry", models: 10, points, equipment: [], skills: [], ...extra });
const recruit = (name: string, points = 120, siteId = "cap", fieldId = "0,0", extra: Record<string, unknown> = {}): Command => ({ type: "recruit", fieldId, siteId, soldier: unit(name, points, extra) });

describe("recruitment", () => {
  it("takes 1 round per started 100 gold (99 → 1, 350 → 4), humans of the first kind one less", () => {
    const s = game((st) => { st.players.A!.factionId = "orcs"; });
    expect(recruitRounds(s, mode, "A", unit("x", 99))).toBe(1);
    expect(recruitRounds(s, mode, "A", unit("x", 350))).toBe(4);
    const h = game();
    expect(recruitRounds(h, mode, "A", unit("x", 350))).toBe(3);
    expect(recruitRounds(h, mode, "A", unit("x", 50))).toBe(1);
  });

  it("pays the points in gold, refunds on cancel and finishes into a new force", () => {
    let s = run(game(), recruit("Halberdiers", 120));
    expect(s.players.A!.resources.gold).toBe(1880);
    const r = s.recruitments[0]!;
    expect(r.roundsLeft).toBe(1);
    expect(applyCommand(s, mode, "A", { type: "cancelRecruit", recruitmentId: r.id }).state.players.A!.resources.gold).toBe(2000);
    s = endRound(s, mode).state;
    const force = Object.values(s.forces).find((f) => f.name === "Halberdiers")!;
    expect(force.fieldId).toBe("0,0");
    expect(force.soldiers[0]!.name).toBe("Halberdiers");
    expect(s.recruitments).toEqual([]);
  });

  it("runs one recruitment per site; two outposts recruit in parallel", () => {
    const s = game((st) => {
      st.fields["1,0"]!.ownerId = "A";
      st.fields["1,0"]!.buildings = [{ id: "op1", typeId: "outpost", extensions: [] }, { id: "op2", typeId: "outpost", extensions: [] }];
    });
    expect(recruitmentSites(s, mode, "A").map((x) => x.siteId)).toEqual(["cap", "op1", "op2"]);
    let t = run(s, recruit("A1", 50, "op1", "1,0"));
    expect(code(() => run(t, recruit("A2", 50, "op1", "1,0")))).toBe("SITE_BUSY");
    t = run(t, recruit("A2", 50, "op2", "1,0"));
    expect(t.recruitments).toHaveLength(2);
    expect(code(() => run(s, recruit("A3", 50, "farm", "1,0")))).toBe("NOT_A_SITE");
  });

  it("refuses taken names, full limits, hunger, missing people and missing gold", () => {
    const s = game();
    expect(code(() => run(s, recruit(s.forces.a1!.soldiers[1]!.name)))).toBe("NAME_TAKEN");
    expect(code(() => run(run(game(), recruit("U1", 10)), recruit("U2", 10)))).toBe("SITE_BUSY");
    const limits = game((st) => { st.forces.a1!.soldiers.push(...[1, 2].map((i) => ({ id: `x${i}`, kind: "unit" as const, name: `Extra ${i}`, typeId: "infantry", models: 10, points: 10, equipment: [], skills: [], wounds: [] }))); });
    expect(code(() => run(limits, recruit("Fifth")))).toBe("LIMIT_REACHED");
    expect(code(() => run(game((st) => { st.players.A!.starvingRounds = 1; }), recruit("Hungry")))).toBe("STARVING");
    expect(code(() => run(game((st) => { st.players.A!.resources.population = 10; }), recruit("Crowded")))).toBe("NOT_ENOUGH_POPULATION");
    expect(code(() => run(game((st) => { st.players.A!.resources.gold = 50; }), recruit("Poor", 120)))).toBe("NOT_ENOUGH_GOLD");
  });
});

describe("split and merge", () => {
  it("splits picked soldiers into a new force on the same field", () => {
    const s = game();
    const [, u1] = s.forces.a1!.soldiers;
    const t = run(s, { type: "split", forceId: "a1", soldierIds: [u1!.id], name: "Pickets" });
    const pickets = Object.values(t.forces).find((f) => f.name === "Pickets")!;
    expect(pickets.soldiers.map((x) => x.id)).toEqual([u1!.id]);
    expect(pickets.fieldId).toBe("0,0");
    expect(t.forces.a1!.soldiers).toHaveLength(2);
    expect(code(() => run(s, { type: "split", forceId: "a1", soldierIds: s.forces.a1!.soldiers.map((x) => x.id), name: "All" }))).toBe("EMPTY_SELECTION");
  });

  it("merges after one round and blocks moves until then", () => {
    let s = game();
    const [, u1] = s.forces.a1!.soldiers;
    s = run(s, { type: "split", forceId: "a1", soldierIds: [u1!.id], name: "Pickets" });
    const pickets = Object.values(s.forces).find((f) => f.name === "Pickets")!;
    s = run(s, { type: "merge", fieldId: "0,0", soldierIds: [u1!.id, s.forces.a1!.soldiers[0]!.id], name: "Guard" });
    expect(code(() => run(s, { type: "planMove", forceId: pickets.id, to: "1,0" }))).toBe("MERGING");
    s = endRound(s, mode).state;
    const guard = Object.values(s.forces).find((f) => f.name === "Guard")!;
    expect(guard.soldiers).toHaveLength(2);
    expect(s.forces[pickets.id]).toBeUndefined();
    expect(s.forces.a1!.soldiers).toHaveLength(1);
    expect(s.merges).toEqual([]);
  });
});

describe("supply", () => {
  it("pays every round, builds a streak and resets it when goods run out", () => {
    let s = game((st) => { st.players.A!.resources.arrows = 100; });
    s = run(s, { type: "setSupply", forceId: "a1", good: "arrows", on: true });
    s = endRound(s, mode).state;
    // captain 4 + 2 units × 10 models × 2
    expect(s.players.A!.resources.arrows).toBe(100 - 44);
    expect(s.forces.a1!.supply.arrows).toEqual({ on: true, streak: 1 });
    s = endRound(s, mode).state;
    expect(s.players.A!.resources.arrows).toBe(12);
    s = endRound(s, mode).state;
    expect(s.players.A!.resources.arrows).toBe(12);
    expect(s.forces.a1!.supply.arrows!.streak).toBe(0);
    expect(s.log.some((e) => e.kind === "supplyFailed")).toBe(true);
  });

  it("halves arrows with mass-produced arrows", () => {
    let s = game((st) => {
      st.players.A!.resources.arrows = 100;
      st.players.A!.research.done.push(Object.values(mode.research).flatMap((t) => Object.values(t.groups).flatMap((g) => Object.entries(g.nodes))).find(([, n]) => n.unlocks.includes("ability:mass_arrows"))![0]);
    });
    s = run(s, { type: "setSupply", forceId: "a1", good: "arrows", on: true });
    expect(endRound(s, mode).state.players.A!.resources.arrows).toBe(100 - 22);
  });
});

describe("healing", () => {
  it("counts wounds and unavailable rounds down; potions after 3 rounds heal twice as fast", () => {
    let s = game();
    const cap = s.forces.a1!.soldiers[0]!;
    cap.wounds = [{ text: "2d6:4", roll: 4, roundsLeft: 3 }];
    s.forces.a1!.soldiers[1]!.unavailableRounds = 1;
    s = endRound(s, mode).state;
    expect(s.forces.a1!.soldiers[0]!.wounds[0]!.roundsLeft).toBe(2);
    expect(s.forces.a1!.soldiers[1]!.unavailableRounds).toBeUndefined();
    const fast = game((st) => {
      st.forces.a1!.soldiers[0]!.wounds = [{ text: "2d6:4", roll: 4, roundsLeft: 3 }];
      st.forces.a1!.supply.potions = { on: true, streak: 3 };
      st.players.A!.resources.potions = 100;
    });
    expect(endRound(fast, mode).state.forces.a1!.soldiers[0]!.wounds[0]!.roundsLeft).toBe(1);
  });
});
