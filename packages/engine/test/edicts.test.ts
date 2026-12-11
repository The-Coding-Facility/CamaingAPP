import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { economyOf } from "../src/economy.js";
import { edictBlocker, edictCost } from "../src/edicts.js";
import { realmMods } from "../src/realm.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { visibleFieldIds } from "../src/vision.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const issue = (s: GameState, edictId: string, extra: Record<string, string> = {}, pid = "A") => applyCommand(s, mode, pid, { type: "issueEdict", edictId, ...extra }).state;
const next = (s: GameState) => endRound(s, mode).state;
const gold = (s: GameState, pid = "A") => s.players[pid]!.resources.gold ?? 0;

describe("interventions", () => {
  it("Propaganda costs 200 gold and 1 AP and gives 10 prestige; then it cools down for 3 rounds", () => {
    const s0 = realmGame();
    const s = issue(s0, "propaganda");
    expect(gold(s)).toBe(800);
    expect(s.players.A!.ap).toBe(s0.players.A!.ap - 1);
    expect(s.players.A!.resources.prestige).toBe(60);
    expect(() => issue(s, "propaganda")).toThrow(expect.objectContaining({ code: "COOLDOWN" }));
    expect(edictBlocker(s, mode, "A", "propaganda")).toBe("COOLDOWN");
    let later = next(next(s));
    expect(edictBlocker(later, mode, "A", "propaganda")).toBe("COOLDOWN");
    later = next(later);
    expect(edictBlocker(later, mode, "A", "propaganda")).toBeNull();
  });

  it("refuses an edict the realm cannot pay", () => {
    const s = realmGame((st) => (st.players.A!.resources.gold = 100));
    expect(edictBlocker(s, mode, "A", "propaganda")).toBe("NOT_ENOUGH_GOLD");
    expect(() => issue(s, "propaganda")).toThrow(expect.objectContaining({ code: "NOT_ENOUGH_GOLD" }));
    const noAp = realmGame((st) => (st.players.A!.ap = 0));
    expect(edictBlocker(noAp, mode, "A", "propaganda")).toBe("NOT_ENOUGH_AP");
  });

  it("Special taxes give 300 gold and lower production by 10 % for 3 rounds", () => {
    const s = issue(realmGame(), "special_taxes");
    expect(gold(s)).toBe(1300);
    expect(realmMods(s, mode, "A").productionPct).toBe(-10);
    const wood = (st: GameState) => economyOf(st, mode, "A").parts.find((p) => p.instanceId === "lum1")!.produces.wood;
    expect(wood(s)).toBe(18);
    expect(wood(realmGame())).toBe(20);
    const after = next(next(next(s)));
    expect(realmMods(after, mode, "A").productionPct).toBe(0);
  });

  it("Distribute medicine cures an infected own field and costs 5 more prestige each time", () => {
    const s0 = realmGame((st) => (st.fields["1,0"]!.infected = true));
    expect(edictCost(s0, mode, "A", "distribute_medicine")).toMatchObject({ prestige: 5, herbs: 10, ap: 1 });
    expect(() => issue(s0, "distribute_medicine", { fieldId: "0,0" })).toThrow(expect.objectContaining({ code: "BAD_TARGET" }));
    const s = issue(s0, "distribute_medicine", { fieldId: "1,0" });
    expect(s.fields["1,0"]!.infected).toBeFalsy();
    expect(edictCost(s, mode, "A", "distribute_medicine").prestige).toBe(10);
  });

  it("Conscription costs 10 population and puts recruits at the capital", () => {
    const s = issue(realmGame(), "conscription");
    expect(s.players.A!.resources.population).toBe(20);
    const recruits = Object.values(s.forces).find((f) => f.ownerId === "A" && f.soldiers[0]!.name === "Conscripts")!;
    expect(recruits.fieldId).toBe("0,0");
    expect(recruits.soldiers[0]).toMatchObject({ kind: "unit", models: 10, typeId: "infantry" });
  });

  it("Send spies shows the target realm's fields for 2 rounds", () => {
    const s0 = realmGame((st) => (st.fields["-3,3"]!.ownerId = "B"));
    expect(visibleFieldIds(s0, mode, "A").has("-3,3")).toBe(false);
    expect(() => issue(s0, "send_spies")).toThrow(expect.objectContaining({ code: "BAD_TARGET" }));
    const s = issue(s0, "send_spies", { targetPlayerId: "B" });
    expect(visibleFieldIds(s, mode, "A").has("-3,3")).toBe(true);
    expect(visibleFieldIds(next(s), mode, "A").has("-3,3")).toBe(true);
    expect(visibleFieldIds(next(next(s)), mode, "A").has("-3,3")).toBe(false);
  });
});

describe("rituals", () => {
  it("belong to their faction only", () => {
    const s = realmGame();
    expect(edictBlocker(s, mode, "A", "spread_plague")).toBe("NOT_YOUR_FACTION");
    expect(() => issue(s, "spread_plague", { fieldId: "2,0" })).toThrow(expect.objectContaining({ code: "NOT_YOUR_FACTION" }));
  });

  it("Spread plague infects a field next to the realm and costs faction resource", () => {
    const s0 = realmGame((st) => (st.players.A!.factionId = "chaos_3"));
    expect(() => issue(s0, "spread_plague", { fieldId: "3,-3" })).toThrow(expect.objectContaining({ code: "BAD_TARGET" }));
    const s = issue(s0, "spread_plague", { fieldId: "2,0" });
    expect(s.fields["2,0"]!.infected).toBe(true);
    expect(s.players.A!.resources.faction_resource).toBe(25);
  });

  it("Great awakening brings a fallen soldier back to the capital", () => {
    const fallen = { id: "s99", kind: "unit" as const, name: "Grave guard", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] };
    const none = realmGame((st) => (st.players.A!.factionId = "undead_1"));
    expect(() => issue(none, "great_awakening")).toThrow(expect.objectContaining({ code: "NOTHING_TO_REVIVE" }));
    const s = issue(realmGame((st) => { st.players.A!.factionId = "undead_1"; st.players.A!.fallen = [fallen]; }), "great_awakening", { soldierId: "s99" });
    expect(s.players.A!.fallen).toEqual([]);
    expect(Object.values(s.forces).some((f) => f.fieldId === "0,0" && f.soldiers.some((x) => x.name === "Grave guard"))).toBe(true);
  });

  it("Rally lets forces move one field more this round and none the next", () => {
    const s = issue(realmGame((st) => (st.players.A!.factionId = "orcs")), "rally");
    expect(realmMods(s, mode, "A").extraMove).toBe(1);
    const n = next(s);
    expect(realmMods(n, mode, "A")).toMatchObject({ extraMove: 0, noMove: 1 });
    expect(() => applyCommand(n, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" })).toThrow(expect.objectContaining({ code: "EXHAUSTED" }));
  });
});

describe("decrees", () => {
  it("Tax reform raises gold income by 15 % for 2 prestige per round and lapses without prestige", () => {
    const s = applyCommand(realmGame(), mode, "A", { type: "setDecree", decreeId: "tax_reform", on: true }).state;
    expect(s.players.A!.edicts.decrees).toEqual(["tax_reform"]);
    const goldIn = (st: GameState) => economyOf(st, mode, "A").perRound.gold!.in.reduce((sum, x) => sum + x.amount, 0);
    // The 15 % apply to building gold, not to the gold per head (0.8.0).
    const head = (st: GameState) => economyOf(st, mode, "A").perRound.gold!.in.find((x) => x.label === "population")?.amount ?? 0;
    expect(goldIn(s)).toBe(goldIn(realmGame()) + Math.floor((goldIn(realmGame()) - head(realmGame())) * 0.15));
    const paid = next(s);
    expect(paid.players.A!.resources.prestige).toBeLessThan(realmGame().players.A!.resources.prestige! + 1);
    const broke = next(applyCommand(realmGame((st) => (st.players.A!.resources.prestige = 0)), mode, "A", { type: "setDecree", decreeId: "tax_reform", on: true }).state);
    expect(broke.players.A!.edicts.decrees).toEqual([]);
    expect(broke.log.some((e) => e.kind === "decreeLapsed")).toBe(true);
  });

  it("Martial law adds tactical advantage at home and costs production", () => {
    const s = applyCommand(realmGame(), mode, "A", { type: "setDecree", decreeId: "martial_law", on: true }).state;
    expect(realmMods(s, mode, "A")).toMatchObject({ tacticalHome: 1, productionPct: -10 });
    const off = applyCommand(s, mode, "A", { type: "setDecree", decreeId: "martial_law", on: false }).state;
    expect(realmMods(off, mode, "A").tacticalHome).toBe(0);
  });
});
