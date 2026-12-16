import { describe, expect, it } from "vitest";
import { traitEffect } from "../src/army.js";
import { battleInfo } from "../src/battle.js";
import { applyCommand } from "../src/commands.js";
import { controlGain } from "../src/control.js";
import { economyOf } from "../src/economy.js";
import { buildRounds, researchPrice } from "../src/economy-commands.js";
import { createGame } from "../src/game.js";
import { priceOf } from "../src/price-list.js";
import { endRound } from "../src/round.js";
import { adjacentIds } from "../src/topology.js";
import type { Battle, GameState } from "../src/types.js";
import type { ModeData } from "@warforge/modes";
import { burningWorlds, settings } from "./helpers.js";

const base = burningWorlds();
/** Burning Worlds with the Foundry Kin abilities replaced by `effects`, a special resource, and 6-round scrap yards. */
function modeWith(effects: Record<string, number | boolean>): ModeData {
  const m = structuredClone(base);
  m.factions.foundry_kin!.traits = [{ id: "t", text: { en: "t", de: "t" }, effects }];
  m.resources.faction_resource ??= { name: { en: "Special", de: "Sonder" }, start: 0, max: null, market: null, saleOnly: false };
  m.buildings.scrap_yard!.buildTime = 6;
  m.rules.economy.capitalUpgradeTime = 6;
  return m;
}
const game = (m: ModeData): GameState =>
  createGame({ mode: m, settings: settings({ playerCount: 2, startingGold: 5000 }), players: [
    { id: "A", name: "Anna", factionId: "foundry_kin", color: "#e8545b" },
    { id: "B", name: "Brand", factionId: "spire_wardens", color: "#5b8fd1" },
  ] });
const owned = (s: GameState, pid: string) => Object.values(s.fields).filter((f) => f.ownerId === pid);
const freeOwn = (s: GameState, pid: string) => owned(s, pid).find((f) => f.buildings.length === 0)!;

describe("new effects of abilities (0.13.0)", () => {
  it("creditsPerField levies Credits on every own territory", () => {
    const m = modeWith({ creditsPerField: 10 });
    const s = game(m);
    const n = owned(s, "A").length;
    const plain = economyOf(s, modeWith({}), "A").fixedIncome.gold ?? 0;
    const e = economyOf(s, m, "A");
    expect((e.fixedIncome.gold ?? 0) - plain).toBe(10 * n);
    expect(e.perRound.gold!.in.find((x) => x.label === "tax")!.amount).toBe(10 * n);
  });

  it("creditsPct adds Credits from buildings (the hideout included)", () => {
    const m = modeWith({ creditsPct: 20 });
    const s = game(m);
    const credits = (mode: ModeData) => economyOf(s, mode, "A").perRound.gold!.in.filter((x) => x.label !== "tax").reduce((n, x) => n + x.amount, 0);
    const plain = credits(modeWith({}));
    expect(plain).toBeGreaterThan(0);
    expect(credits(m)).toBe(Math.floor(plain * 1.2));
  });

  it("factionResourcePerRound and factionResourcePerField pay the special resource every round", () => {
    const m = modeWith({ factionResourcePerRound: 3, factionResourcePerField: 1 });
    const s = game(m);
    const n = owned(s, "A").length;
    expect(economyOf(s, m, "A").fixedIncome.faction_resource).toBe(3 + n);
    expect(economyOf(s, m, "A").perRound.faction_resource!.in.find((x) => x.label === "factionType")!.amount).toBe(3 + n);
    const after = endRound(s, m).state;
    expect(after.players.A!.resources.faction_resource).toBe(3 + n);
    expect(after.players.B!.resources.faction_resource ?? 0).toBe(0);
  });

  it("buildRoundsDelta shortens building and hideout upgrades, never below 1 round", () => {
    const m = modeWith({ buildRoundsDelta: -2 });
    let s = game(m);
    const f = freeOwn(s, "A");
    s = applyCommand(s, m, "A", { type: "build", fieldId: f.id, buildingId: "scrap_yard" }).state;
    expect(s.fields[f.id]!.buildings.at(-1)!.roundsLeft).toBe(Math.max(1, buildRounds(m, f.terrain, 6) - 2));
    const fast = modeWith({ buildRoundsDelta: -10 });
    const s2 = applyCommand(game(fast), fast, "A", { type: "build", fieldId: f.id, buildingId: "scrap_yard" }).state;
    expect(s2.fields[f.id]!.buildings.at(-1)!.roundsLeft).toBe(1);
    const s3 = game(m);
    s3.players.A!.research.done.push(...Object.values(m.research).flatMap((t) => Object.values(t.groups).filter((g) => !g.factions).flatMap((g) => Object.keys(g.nodes))));
    const up = applyCommand(s3, m, "A", { type: "upgradeCapital", level: "fortified_hideout" }).state;
    expect(up.players.A!.capitalUpgrade!.roundsLeft).toBe(4);
  });

  it("apPerRound adds action points at the round change", () => {
    const m = modeWith({ apPerRound: 1 });
    const s = game(m);
    s.players.A!.ap = 0;
    s.players.B!.ap = 0;
    const after = endRound(s, m).state;
    expect(after.players.A!.ap).toBe(after.players.B!.ap + 1);
  });

  it("controlGainPct makes control build up faster", () => {
    const m = modeWith({ controlGainPct: 50 });
    const s = game(m);
    const target = owned(s, "A").flatMap((f) => adjacentIds(s, f.id)).find((id) => s.fields[id]!.ownerId === null && m.terrain[s.fields[id]!.terrain]!.claimable)!;
    const plain = controlGain(s, modeWith({}), "A", target);
    expect(plain).toBeGreaterThan(0);
    expect(controlGain(s, m, "A", target)).toBe(Math.round(plain * 1.5));
  });

  it("tacticalAdvantageDefence helps a realm that defends", () => {
    const m = modeWith({ tacticalAdvantageDefence: 2 });
    const s = game(m);
    const f = owned(s, "A")[0]!;
    const b: Battle = { id: "x1", round: 1, fieldId: f.id, reports: {}, fates: {}, status: "open", sides: [
      { playerId: "B", role: "attacker", forceIds: [], from: {}, points: 100 },
      { playerId: "A", role: "defender", forceIds: [], from: {}, points: 100 },
    ] };
    expect(battleInfo(s, m, b).advantage.A!.score - battleInfo(s, modeWith({}), b).advantage.A!.score).toBe(2);
  });

  it("plunderPct adds plunder from won battles, paid in the mode's plunder resource", () => {
    const m = modeWith({ plunderPct: 50 });
    m.battle.plunderResource = "gold";
    let s = game(m);
    const f = Object.values(s.fields).find((x) => x.ownerId === null && m.terrain[x.terrain]!.passable)!;
    f.camp = true;
    s.battles = [{ id: "x1", round: s.round, fieldId: f.id, reports: {}, fates: {}, status: "open", neutralPoints: 300, sides: [
      { playerId: "neutral", role: "defender", forceIds: [], from: {}, points: 300 },
      { playerId: "A", role: "attacker", forceIds: [], from: {}, points: 300 },
    ] }];
    s.phase = "intermission";
    const before = s.players.A!.resources.gold ?? 0;
    s = applyCommand(s, m, "A", { type: "reportBattle", battleId: "x1", winner: "A", outcomes: {} }).state;
    const gain = (s.players.A!.resources.gold ?? 0) - before;
    expect(gain).toBeGreaterThanOrEqual(Math.floor(m.battle.neutralCamp.plunder * 1.5));
    const plain = modeWith({});
    plain.battle.plunderResource = "gold";
    let p = game(plain);
    p.fields[f.id]!.camp = true;
    p.battles = structuredClone(s.battles).map((b) => ({ ...b, status: "open" as const, reports: {}, result: undefined }));
    p.phase = "intermission";
    const pb = p.players.A!.resources.gold ?? 0;
    p = applyCommand(p, plain, "A", { type: "reportBattle", battleId: "x1", winner: "A", outcomes: {} }).state;
    expect(gain - ((p.players.A!.resources.gold ?? 0) - pb)).toBe(Math.floor(m.battle.neutralCamp.plunder * 1.5) - m.battle.neutralCamp.plunder);
  });

  it("anyFactionItems buys items of every faction on the price list", () => {
    const list = { columns: ["Fraction", "Name", "Costs"], keywords: [], items: [{ id: "i1", faction: "Gang 2", name: "Hook", cost: 15, values: {}, keywords: [] }] };
    const free = modeWith({ anyFactionItems: true });
    const s = game(free);
    s.priceList = list;
    expect(priceOf(s, free, "A", [{ itemId: "i1", count: 1 }]).cost).toBe(15);
    const plainMode = modeWith({});
    const p = game(plainMode);
    p.priceList = list;
    expect(() => priceOf(p, plainMode, "A", [{ itemId: "i1", count: 1 }])).toThrow(/NOT_FOR_FACTION/);
  });
});

describe("research entries with effects and their own currency (0.13.0)", () => {
  const m = modeWith({});
  const tier = Object.keys(m.research)[0]!;
  m.research[tier]!.groups.own = { name: { en: "Own", de: "Eigen" }, exclusive: false, nodes: { own_1: { name: { en: "Own 1", de: "Eigen 1" }, cost: 5, unlocks: [], currency: "faction_resource", effects: { creditsPerField: 7 } } } };

  it("pay with the named resource, not with Credits", () => {
    expect(researchPrice(m, "own_1")).toEqual({ resource: "faction_resource", amount: 5 });
    const credits = Object.values(m.research[tier]!.groups).flatMap((g) => Object.keys(g.nodes)).find((id) => id !== "own_1")!;
    expect(researchPrice(m, credits).resource).toBe(m.rules.research.currency);
    let s = game(m);
    s.players.A!.resources.faction_resource = 8;
    const gold = s.players.A!.resources.gold;
    s = applyCommand(s, m, "A", { type: "research", nodeId: "own_1" }).state;
    expect(s.players.A!.resources.faction_resource).toBe(3);
    expect(s.players.A!.resources.gold).toBe(gold);
    const poor = game(m);
    poor.players.A!.resources.faction_resource = 2;
    expect(() => applyCommand(poor, m, "A", { type: "research", nodeId: "own_1" })).toThrow();
  });

  it("count their effects once researched", () => {
    const s = game(m);
    expect(traitEffect(s, m, "A", "creditsPerField")).toBe(0);
    s.players.A!.research.done.push("own_1");
    expect(traitEffect(s, m, "A", "creditsPerField")).toBe(7);
  });
});
