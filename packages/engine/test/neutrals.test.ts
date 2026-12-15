import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { controlGain } from "../src/control.js";
import { createGame } from "../src/game.js";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import { fieldOutputPct } from "../src/realm.js";
import { endRound } from "../src/round.js";
import { fieldDistance } from "../src/topology.js";
import type { GameState, Outcome } from "../src/types.js";
import { crowns, fixtureGame, PLAYERS, settings } from "./helpers.js";

const mode = crowns();
const N = mode.battle.neutrals;
const run = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, cmd).state;
const report = (s: GameState, pid: string, winner: string, outcomes: Record<string, Outcome> = {}) => run(s, pid, { type: "reportBattle", battleId: s.battles[0]!.id, winner, outcomes });

/** A's force a1 at 0,0, B's b1 far away at 3,0; neutrals switched on (100 % chance) with nothing placed yet. */
function game(prepare?: (s: GameState) => void): GameState {
  const s = migrateState(fixtureGame({ ap: 20, round: 4 }), mode);
  s.settings = { ...s.settings, neutrals: { enabled: true, chancePct: 100 } };
  s.neutrals = { bases: [], armies: [] };
  for (const p of ["A", "B"]) Object.assign(s.players[p]!.resources, { population: 40, food: 500, gold: 100, plunder: 0 });
  s.fields["-3,0"]!.ownerId = "A";
  s.fields["-3,0"]!.buildings = [{ id: "capA", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["3,-3"]!.ownerId = "B";
  s.fields["3,-3"]!.buildings = [{ id: "capB", typeId: "capital", level: "fortified_city", extensions: [] }];
  prepare?.(s);
  return s;
}
/** Walls every neighbour of `at` except `open` with high mountains (impassable). */
const funnel = (s: GameState, at: string, open: string) => {
  const [q, r] = at.split(",").map(Number) as [number, number];
  for (const [dq, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const) {
    const id = `${q + dq},${r + dr}`;
    if (s.fields[id] && id !== open) s.fields[id]!.terrain = "high_mountains";
  }
};

describe("neutral bases (0.12.0)", () => {
  it("are placed away from every start when the campaign switches neutrals on, and not otherwise", () => {
    const on = createGame({ mode, settings: settings({ playerCount: 2, neutrals: { enabled: true, chancePct: 30 } }), players: PLAYERS.slice(0, 2) });
    expect(on.neutrals!.bases.length).toBeGreaterThanOrEqual(1);
    const starts = Object.values(on.fields).filter((f) => f.ownerId !== null).map((f) => f.id);
    for (const b of on.neutrals!.bases) {
      const f = on.fields[b.fieldId]!;
      expect(f.ownerId).toBeNull();
      expect(mode.terrain[f.terrain]!.passable).toBe(true);
      for (const st of starts) expect(fieldDistance(on, st, b.fieldId)).toBeGreaterThanOrEqual(3);
    }
    expect(on.neutrals!.armies).toEqual([]);
    const off = createGame({ mode, settings: settings({ playerCount: 2 }), players: PLAYERS.slice(0, 2) });
    expect(off.neutrals?.bases ?? []).toEqual([]);
  });

  it("send out armies by chance at the round change, up to the limit per base", () => {
    let s = game((st) => { st.neutrals!.bases = [{ id: "nb1", fieldId: "-1,3" }]; });
    s = endRound(s, mode).state;
    expect(s.neutrals!.armies).toHaveLength(1);
    expect(s.neutrals!.armies[0]).toMatchObject({ fieldId: "-1,3", baseId: "nb1", points: N.armyPoints });
    const none = endRound(game((st) => {
      st.settings = { ...st.settings, neutrals: { enabled: true, chancePct: 0 } };
      st.neutrals!.bases = [{ id: "nb1", fieldId: "-1,3" }];
    }), mode).state;
    expect(none.neutrals!.armies).toEqual([]);
    const full = endRound(game((st) => {
      st.neutrals!.bases = [{ id: "nb1", fieldId: "-1,3" }];
      st.neutrals!.armies = Array.from({ length: N.armiesPerBase }, (_, i) => ({ id: `na${i}`, fieldId: "-3,3", points: 300, baseId: "nb1" }));
    }), mode).state;
    expect(full.neutrals!.armies.filter((a) => a.baseId === "nb1")).toHaveLength(N.armiesPerBase);
  });
});

describe("neutral armies (0.12.0)", () => {
  it("roam one step a round to a free passable field, never onto a base or another army", () => {
    const s = game((st) => {
      st.neutrals!.armies = [{ id: "na1", fieldId: "0,-2", points: 300 }];
      st.neutrals!.bases = [{ id: "nb1", fieldId: "1,-2" }];
      funnel(st, "0,-2", "-1,-2");
      st.fields["1,-2"]!.terrain = "plains"; // the base field stays open, but holds a base
    });
    const after = endRound(s, mode).state;
    expect(after.phase).toBe("orders");
    expect(after.neutrals!.armies.find((a) => a.id === "na1")!.fieldId).toBe("-1,-2");
  });

  it("attack a realm's force they walk into; a won defence removes the army and pays plunder", () => {
    let s = game((st) => {
      st.neutrals!.armies = [{ id: "na1", fieldId: "0,-1", points: 300 }];
      funnel(st, "0,-1", "0,0");
    });
    s = endRound(s, mode).state;
    expect(s.phase).toBe("intermission");
    const b = s.battles[0]!;
    expect(b.fieldId).toBe("0,0");
    expect(b.neutral).toEqual({ kind: "army", id: "na1" });
    expect(b.sides.find((x) => x.playerId === "neutral")).toMatchObject({ role: "attacker", points: 300 });
    expect(b.sides.find((x) => x.playerId === "A")).toMatchObject({ role: "defender", forceIds: ["a1"] });
    s = report(s, "A", "A");
    expect(s.battles[0]!.status).toBe("resolved");
    expect(s.neutrals!.armies).toEqual([]);
    expect(s.players.A!.resources.plunder).toBe(N.armyPlunder);
  });

  it("drive a defeated force off the field and take it when they win", () => {
    let s = game((st) => {
      st.neutrals!.armies = [{ id: "na1", fieldId: "0,-1", points: 300 }];
      funnel(st, "0,-1", "0,0");
    });
    s = endRound(s, mode).state;
    s = report(s, "A", "neutral");
    expect(s.forces.a1!.fieldId).not.toBe("0,0");
    expect(s.neutrals!.armies[0]!.fieldId).toBe("0,0");
  });

  it("are fought at the table when a realm marches onto them; winning removes them without a take-over choice", () => {
    let s = game((st) => {
      st.fields["1,0"]!.ownerId = "A"; // the army stands in A's own land
      st.neutrals!.armies = [{ id: "na1", fieldId: "1,0", points: 350 }];
      funnel(st, "1,0", "0,0");
    });
    s = run(s, "A", { type: "planMove", forceId: "a1", to: "1,0" });
    s = endRound(s, mode).state;
    const b = s.battles[0]!;
    expect(b.neutral).toEqual({ kind: "army", id: "na1" });
    expect(b.sides.find((x) => x.playerId === "neutral")).toMatchObject({ role: "defender", points: 350 });
    expect(b.sides.find((x) => x.playerId === "A")).toMatchObject({ role: "attacker", forceIds: ["a1"] });
    s = report(s, "A", "A");
    expect(s.battles[0]!.status).toBe("resolved");
    expect(s.neutrals!.armies).toEqual([]);
    expect(s.forces.a1!.fieldId).toBe("1,0");
  });

  it("make a base a battle too; winning destroys the base", () => {
    let s = game((st) => { st.neutrals!.bases = [{ id: "nb1", fieldId: "1,0" }]; });
    s = run(s, "A", { type: "planMove", forceId: "a1", to: "1,0" });
    s = endRound(s, mode).state;
    const b = s.battles[0]!;
    expect(b.neutral).toEqual({ kind: "base", id: "nb1" });
    expect(b.sides.find((x) => x.playerId === "neutral")!.points).toBe(N.basePoints);
    s = report(s, "A", "A");
    expect(s.neutrals!.bases).toEqual([]);
    expect(s.players.A!.resources.plunder).toBe(N.basePlunder);
  });
});

describe("what neutrals block (0.12.0)", () => {
  it("no control builds up on a field with a base or an army", () => {
    const s = game((st) => {
      st.fields["0,0"]!.ownerId = "A";
      st.forces.a1!.fieldId = "-1,0";
      st.neutrals!.armies = [{ id: "na1", fieldId: "1,0", points: 300 }];
      st.neutrals!.bases = [{ id: "nb1", fieldId: "0,1" }];
    });
    expect(controlGain(s, mode, "A", "1,0")).toBe(0);
    expect(controlGain(s, mode, "A", "0,1")).toBe(0);
    expect(controlGain(s, mode, "A", "1,-1")).toBeGreaterThan(0);
  });

  it("an army standing in a realm's land stops that field's income, and the realm sees it on the map", () => {
    const s = game((st) => {
      st.fields["-2,0"]!.ownerId = "A";
      st.neutrals!.armies = [{ id: "na1", fieldId: "-2,0", points: 300 }];
    });
    expect(fieldOutputPct(s, mode, s.fields["-2,0"]!)).toBe(0);
    expect(fieldOutputPct(s, mode, s.fields["-3,0"]!)).toBe(100);
    const v = projectFor(s, mode, "A");
    expect(v.fields.find((f) => f.id === "-2,0")!.blocked).toBe(true);
    expect(v.neutrals.armies).toEqual([{ id: "na1", fieldId: "-2,0", points: 300 }]);
  });
});
