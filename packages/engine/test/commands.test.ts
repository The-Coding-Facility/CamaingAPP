import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { RuleError } from "../src/errors.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

/** Plans moves of force a1 along `path` and returns the AP cost of each step. */
function costs(state: GameState, path: string[]): number[] {
  const out: number[] = [];
  let s = state;
  for (const to of path) {
    const before = s.players.A!.ap;
    s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to }).state;
    out.push(before - s.players.A!.ap);
  }
  return out;
}

function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.code;
    throw e;
  }
  return "no error";
}

const EAST = ["1,0", "2,0", "3,-1"];

describe("planMove costs", () => {
  it("costs 1, 2, 3 AP for an army's 1st, 2nd and 3rd move", () => {
    expect(costs(fixtureGame({ ap: 6 }), EAST)).toEqual([1, 2, 3]);
  });
  it("costs 1 AP for follow-up moves along roads", () => {
    expect(costs(fixtureGame({ ap: 6, roads: ["0,0", "1,0", "2,0", "3,-1"] }), EAST)).toEqual([1, 1, 1]);
  });
  it("doubles from the 2nd move in summer", () => {
    expect(costs(fixtureGame({ ap: 20, round: 4 }), EAST)).toEqual([1, 4, 6]);
  });
  it("makes the 1st move cost 2 in winter", () => {
    expect(costs(fixtureGame({ ap: 20, round: 10 }), EAST)).toEqual([2, 2, 3]);
  });
  it("doubles every move in a thunderstorm", () => {
    expect(costs(fixtureGame({ ap: 20, weather: "thunderstorm" }), EAST)).toEqual([2, 4, 6]);
  });
  it("adds 1 AP into jungle you do not own", () => {
    expect(costs(fixtureGame({ ap: 20, terrain: { "1,0": "jungle" } }), ["1,0"])).toEqual([2]);
  });
});

describe("planMove rules", () => {
  it("blocks rivers", () => {
    expect(code(() => applyCommand(fixtureGame({ terrain: { "1,0": "river" } }), mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }))).toBe("IMPASSABLE");
  });
  it("lets armies cross a frozen river in winter", () => {
    const res = applyCommand(fixtureGame({ round: 10, ap: 20, terrain: { "1,0": "frozen_river" } }), mode, "A", { type: "planMove", forceId: "a1", to: "1,0" });
    expect(res.state.forces.a1!.plannedPath).toEqual(["1,0"]);
  });
  it("only allows neighboring fields of the last planned step", () => {
    expect(code(() => applyCommand(fixtureGame(), mode, "A", { type: "planMove", forceId: "a1", to: "2,0" }))).toBe("NOT_ADJACENT");
  });
  it("stops armies when gold is negative", () => {
    const g = fixtureGame();
    g.players.A!.resources.gold = -1;
    expect(code(() => applyCommand(g, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }))).toBe("NEGATIVE_GOLD");
  });
  it("refuses moves that cost more AP than left", () => {
    expect(code(() => costs(fixtureGame({ ap: 2 }), EAST))).toBe("NOT_ENOUGH_AP");
  });
  it("refuses other players' forces", () => {
    expect(code(() => applyCommand(fixtureGame(), mode, "A", { type: "planMove", forceId: "b1", to: "2,0" }))).toBe("NOT_YOUR_FORCE");
  });
  it("allows marching onto a visible enemy force (that is an attack)", () => {
    const g = fixtureGame({ ap: 20 });
    g.forces.b1!.fieldId = "1,0";
    expect(applyCommand(g, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }).state.forces.a1!.plannedPath).toEqual(["1,0"]);
  });
  it("refunds exactly the last step on cancel", () => {
    const g = fixtureGame({ ap: 20, round: 4 });
    let s = applyCommand(g, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }).state;
    s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "2,0" }).state;
    expect(s.players.A!.ap).toBe(15);
    s = applyCommand(s, mode, "A", { type: "cancelMove", forceId: "a1" }).state;
    expect(s.players.A!.ap).toBe(19);
    expect(s.forces.a1!.plannedPath).toEqual(["1,0"]);
    expect(s.forces.a1!.movesThisRound).toBe(1);
  });
  it("never mutates the input state", () => {
    const g = fixtureGame();
    const copy = structuredClone(g);
    applyCommand(g, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" });
    expect(g).toEqual(copy);
  });
});

describe("claimField", () => {
  it("needs full control", () => {
    const g = fixtureGame();
    g.fields["0,0"]!.controlBy.A = 75;
    expect(code(() => applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }))).toBe("CANNOT_CLAIM");
  });
  it("claims with full control for 5 prestige and 1 AP and builds a settlement", () => {
    const g = fixtureGame();
    g.fields["0,0"]!.controlBy.A = 100;
    g.players.A!.resources.prestige = 5;
    const s = applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }).state;
    expect(s.fields["0,0"]!.ownerId).toBe("A");
    expect(s.fields["0,0"]!.buildings).toMatchObject([{ typeId: "settlement", extensions: [] }]);
    expect(s.players.A!.resources.prestige).toBe(0);
    expect(s.players.A!.ap).toBe(5);
  });
  it("needs enough prestige", () => {
    const g = fixtureGame();
    g.fields["0,0"]!.controlBy.A = 100;
    g.players.A!.resources.prestige = 4;
    expect(code(() => applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }))).toBe("NOT_ENOUGH_PRESTIGE");
  });
  it("cannot claim rivers", () => {
    const g = fixtureGame({ terrain: { "0,0": "river" } });
    g.fields["0,0"]!.controlBy.A = 100;
    expect(code(() => applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }))).toBe("CANNOT_CLAIM");
  });
});

describe("setReady", () => {
  it("marks the player ready", () => {
    expect(applyCommand(fixtureGame(), mode, "A", { type: "setReady", ready: true }).state.players.A!.ready).toBe(true);
  });
  it("is allowed while battles are fought, unlike orders", () => {
    const g = fixtureGame();
    g.phase = "intermission";
    expect(applyCommand(g, mode, "A", { type: "setReady", ready: true }).state.players.A!.ready).toBe(true);
    expect(code(() => applyCommand(g, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }))).toBe("PHASE");
  });
});
