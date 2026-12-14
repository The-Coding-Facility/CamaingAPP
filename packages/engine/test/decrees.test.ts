import { describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import { applyCommand } from "../src/commands.js";
import { economyOf } from "../src/economy.js";
import { decreeBlocker } from "../src/edicts.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const set = (s: GameState, decreeId: string, on: boolean, m: ModeData = mode) => applyCommand(s, m, "A", { type: "setDecree", decreeId, on }).state;
const next = (s: GameState, m: ModeData = mode) => endRound(s, m).state;
const A = (s: GameState) => s.players.A!;

describe("decrees with cost and delay (0.9.0)", () => {
  it("close borders costs once and takes effect a round later", () => {
    const s0 = realmGame();
    const s = set(s0, "close_borders", true);
    expect(A(s).ap).toBe(A(s0).ap - 1);
    expect(A(s).resources.prestige).toBe(A(s0).resources.prestige! - 1);
    expect(A(s).edicts.pending).toEqual([{ decreeId: "close_borders", on: true, round: s0.round + 1 }]);
    expect(A(s).edicts.decrees).not.toContain("close_borders");
    expect(s.log.some((e) => e.kind === "decreePending")).toBe(true);
    const later = next(s);
    expect(A(later).edicts.decrees).toContain("close_borders");
    expect(A(later).edicts.pending).toEqual([]);
    expect(later.log.some((e) => e.kind === "decreeIssued" && e.data.decreeId === "close_borders")).toBe(true);
    // No upkeep: the next round costs nothing beyond what a realm without it pays.
    expect(A(next(later)).resources.prestige).toBe(A(next(next(set(s0, "close_borders", true)))).resources.prestige);
  });

  it("stops growth while active", () => {
    const due = (s: GameState) => {
      A(s).growthTimer = 99;
      A(s).resources.population = 30;
      A(s).resources.food = 1000;
    };
    const active = next(set(realmGame(), "close_borders", true));
    due(active);
    expect(A(next(active)).resources.population).toBe(30);
    const free = next(realmGame());
    due(free);
    expect(A(next(free)).resources.population).toBe(31);
    const lifted = next(set(active, "close_borders", false));
    expect(A(lifted).edicts.decrees).not.toContain("close_borders");
    due(lifted);
    expect(A(next(lifted)).resources.population).toBe(31);
  });

  it("lifting takes a round and costs nothing", () => {
    const active = next(set(realmGame(), "close_borders", true));
    const s = set(active, "close_borders", false);
    expect(A(s).edicts.decrees).toContain("close_borders");
    expect(A(s).edicts.pending).toEqual([{ decreeId: "close_borders", on: false, round: active.round + 1 }]);
    expect(A(s).resources).toEqual(A(active).resources);
    expect(A(s).ap).toBe(A(active).ap);
    const later = next(s);
    expect(A(later).edicts.decrees).not.toContain("close_borders");
    expect(A(later).edicts.pending).toEqual([]);
    expect(later.log.some((e) => e.kind === "decreeRevoked" && e.data.decreeId === "close_borders")).toBe(true);
  });

  it("cancelling a pending issue drops it without a refund", () => {
    const s0 = realmGame();
    const s = set(set(s0, "close_borders", true), "close_borders", false);
    expect(A(s).edicts.pending).toEqual([]);
    expect(A(s).resources.prestige).toBe(A(s0).resources.prestige! - 1);
    expect(A(s).ap).toBe(A(s0).ap - 1);
    expect(A(next(s)).edicts.decrees).not.toContain("close_borders");
  });

  it("refuses issuing while a revoke is pending, and when the realm cannot pay", () => {
    const revoking = set(next(set(realmGame(), "close_borders", true)), "close_borders", false);
    expect(decreeBlocker(revoking, mode, "A", "close_borders", true)).toBe("ALREADY");
    expect(() => set(revoking, "close_borders", true)).toThrow(expect.objectContaining({ code: "ALREADY" }));
    const issued = set(realmGame(), "close_borders", true);
    expect(() => set(issued, "close_borders", true)).toThrow(expect.objectContaining({ code: "ALREADY" }));
    const noAp = realmGame((st) => (st.players.A!.ap = 0));
    expect(() => set(noAp, "close_borders", true)).toThrow(expect.objectContaining({ code: "NOT_ENOUGH_AP" }));
    const noPrestige = realmGame((st) => (st.players.A!.resources.prestige = 0));
    expect(decreeBlocker(noPrestige, mode, "A", "close_borders", true)).toBe("NOT_ENOUGH_PRESTIGE");
    expect(decreeBlocker(realmGame(), mode, "A", "close_borders", true)).toBeNull();
  });

  it("pays no upkeep while pending", () => {
    const slow = structuredClone(mode);
    slow.edicts.decrees.tax_reform!.delay = { on: 1, off: 1 };
    const prestige = (s: GameState) => A(s).resources.prestige;
    const issued = next(set(realmGame(), "tax_reform", true, slow), slow);
    expect(prestige(issued)).toBe(prestige(next(realmGame(), slow)));
    expect(A(issued).edicts.decrees).toContain("tax_reform");
    expect(prestige(next(issued, slow))).toBe(prestige(next(next(realmGame(), slow), slow))! - 2);
  });

  it("leaves immediate decrees as they were", () => {
    const s0 = realmGame();
    const on = set(s0, "tax_reform", true);
    expect(A(on).edicts.decrees).toEqual(["tax_reform"]);
    expect(A(on).edicts.pending).toEqual([]);
    expect(A(on).ap).toBe(A(s0).ap);
    const off = set(on, "tax_reform", false);
    expect(A(off).edicts.decrees).toEqual([]);
    expect(A(off).edicts.pending).toEqual([]);
  });

  it("pays the tax reform gold that the economy page shows", () => {
    const on = set(realmGame(), "tax_reform", true);
    const extra = economyOf(on, mode, "A").perRound.gold!.in.find((x) => x.label === "edicts")!.amount;
    expect(extra).toBeGreaterThan(0);
    expect(A(next(on)).resources.gold).toBe(A(next(realmGame())).resources.gold! + extra);
  });
});

describe("capital food (0.9.0)", () => {
  it("gives 25 food per round through fixed income", () => {
    const e = economyOf(realmGame(), mode, "A");
    expect(e.fixedIncome.food).toBe(25);
    expect(e.perRound.food!.in).toContainEqual({ label: "capital", fieldId: "0,0", amount: 25 });
  });

  it("migrates a v6 save to v7 with no pending decrees", () => {
    const old = structuredClone(realmGame()) as GameState & { version: number };
    old.version = 6;
    for (const p of Object.values(old.players)) delete (p.edicts as Partial<GameState["players"][string]["edicts"]>).pending;
    const s = migrateState(old as GameState, mode);
    expect(s.version).toBe(8);
    expect(s.players.A!.edicts.pending).toEqual([]);
  });
});

describe("capital research and disease (0.10.0)", () => {
  it("reduces the capital's research on an infected or blocked capital field", () => {
    const base = economyOf(realmGame(), mode, "A").researchPerRound;
    const pct = 100 - mode.edicts.disease.productionPenaltyPct;
    const sick = realmGame((st) => (st.fields["0,0"]!.infected = true));
    expect(economyOf(sick, mode, "A").researchPerRound).toBe(Math.floor((base * pct) / 100));
    const blocked = realmGame((st) => (st.fields["0,0"]!.blockedUntil = st.round));
    expect(economyOf(blocked, mode, "A").researchPerRound).toBe(0);
  });
});
