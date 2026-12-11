import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { controlGain } from "../src/control.js";
import { economyOf } from "../src/economy.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const next = (s: GameState) => endRound(s, mode).state;
const rounds = (s: GameState, n: number) => Array.from({ length: n }).reduce<GameState>((st) => next(st), s);
const ctrl = (s: GameState, field: string, pid: string) => s.fields[field]!.controlBy[pid] ?? 0;

// realmGame: A owns 0,0 (capital) and 1,0; B owns 3,0 (capital); a1 at 0,0, b1 at 3,0.
describe("border control", () => {
  it("lets fields next to the own land gain control without troops", () => {
    const s = rounds(realmGame(), 4);
    expect(ctrl(next(realmGame()), "1,1", "A")).toBe(25);
    expect(ctrl(s, "1,1", "A")).toBe(100);
    const claimed = applyCommand(s, mode, "A", { type: "claimField", fieldId: "1,1" }).state;
    expect(claimed.fields["1,1"]!.ownerId).toBe("A");
  });

  it("doubles the gain with a force on a border field", () => {
    const s = realmGame((st) => (st.forces.a1!.fieldId = "1,1"));
    expect(ctrl(next(s), "1,1", "A")).toBe(50);
    expect(controlGain(s, mode, "A", "1,1")).toBe(50);
  });

  it("leaves other fields to forces alone", () => {
    const s = realmGame((st) => (st.forces.a1!.fieldId = "-3,3"));
    const after = next(s);
    expect(ctrl(after, "-3,3", "A")).toBe(25);
    expect(ctrl(after, "-2,3", "A")).toBe(0);
    expect(controlGain(s, mode, "A", "-3,3")).toBe(25);
    expect(controlGain(s, mode, "A", "-2,3")).toBe(0);
  });

  it("counts each realm once per field", () => {
    const after = next(realmGame());
    expect(ctrl(after, "2,0", "A")).toBe(25); // borders A's 1,0 and B's 3,0
    expect(ctrl(after, "2,0", "B")).toBe(25);
    expect(ctrl(after, "0,1", "A")).toBe(25); // borders two of A's fields
  });

  it("gives nothing on terrain that cannot be claimed", () => {
    const s = realmGame((st) => (st.fields["1,1"]!.terrain = "river"));
    expect(ctrl(next(s), "1,1", "A")).toBe(0);
    expect(controlGain(s, mode, "A", "1,1")).toBe(0);
  });

  it("tells the viewer the gain per round", () => {
    const view = projectFor(realmGame(), mode, "A");
    expect(view.fields.find((f) => f.id === "1,1")!.controlGain).toBe(25);
    expect(view.fields.find((f) => f.id === "0,0")!.controlGain).toBeUndefined();
  });
});

describe("gold per head and capital prestige", () => {
  it("pays gold per head and prestige from the capital as income lines", () => {
    const s = realmGame();
    const e = economyOf(s, mode, "A");
    const pop = s.players.A!.resources.population!;
    expect(e.fixedIncome.gold).toBe(pop * 5);
    expect(e.perRound.gold!.in).toContainEqual(expect.objectContaining({ label: "population", amount: pop * 5 }));
    expect(e.fixedIncome.prestige).toBe(1);
    expect(e.perRound.prestige!.in).toContainEqual(expect.objectContaining({ label: "capital", amount: 1 }));
  });

  it("raises gold and prestige at round end within the store limits", () => {
    const s0 = realmGame((st) => {
      st.players.A!.resources.gold = 4990;
      st.players.A!.resources.prestige = 50;
    });
    const s = next(s0);
    expect(s.players.A!.resources.gold).toBe(5000); // the Fortified City's gold store
    expect(s.players.A!.resources.prestige).toBeGreaterThanOrEqual(51);
  });

  it("gives no capital prestige without a capital", () => {
    const s = realmGame((st) => (st.fields["3,0"]!.buildings = []));
    expect(economyOf(s, mode, "B").fixedIncome.prestige).toBeUndefined();
  });
});
