import { researchCurrency } from "./resources.js";
import { traitEffect } from "./army.js";
import { marketBarred } from "./abilities.js";
import { realmMods } from "./realm.js";
import type { ModeData } from "@warforge/modes";
import { capitalOf, nodeUnlocks } from "./economy.js";
import { RuleError } from "./errors.js";
import { newBuildingId } from "./migrate.js";
import type { FieldId, GameEvent, GameState, PlayerId, PlayerState } from "./types.js";

export type EconomyCommand =
  | { type: "build"; fieldId: FieldId; buildingId: string }
  | { type: "extend"; fieldId: FieldId; instanceId: string; extensionId: string }
  | { type: "demolish"; fieldId: FieldId; instanceId: string; extensionId?: string }
  | { type: "setStaffed"; fieldId: FieldId; instanceId: string; key: string; on: boolean }
  | { type: "upgradeCapital"; level: string }
  | { type: "research"; nodeId: string }
  | { type: "road"; fieldId: FieldId; build: boolean }
  | { type: "trade"; resourceId: string; amount: number; side: "buy" | "sell"; pay?: "gold" | "research_points" };

export const ECONOMY_COMMANDS = new Set<EconomyCommand["type"]>(["build", "extend", "demolish", "setStaffed", "upgradeCapital", "research", "road", "trade"]);

/** Buildings that cannot be placed by the build command. */
const NOT_BUILDABLE = new Set(["capital", "settlement", "road"]);
/** Placeable only from later stages. */
/** At most one per field (grand site) or per player (faction building). */
const ONE_PER_FIELD = new Set(["grand_site"]);
const ONE_PER_PLAYER = new Set(["faction_building"]);

export interface TradeQuote {
  unitPrices: number[];
  total: number;
  /** Market price after the trade (not rounded). */
  endPrice: number;
}

/** Price of `amount` units: each unit costs the rounded current price, then the price moves `stepPct` %; clamped to min/max. */
export function tradeQuote(price: number, market: { min: number; max: number; start?: number }, amount: number, side: "buy" | "sell", stepPct: number, bonusPerUnit = 0): TradeQuote {
  const clamp = (p: number) => Math.min(market.max, Math.max(market.min, p));
  let p = clamp(price);
  const unitPrices: number[] = [];
  for (let i = 0; i < amount; i++) {
    unitPrices.push(Math.round(p) + (side === "sell" ? bonusPerUnit : 0));
    p = clamp(p * (side === "buy" ? 1 + stepPct / 100 : 1 - stepPct / 100));
  }
  return { unitPrices, total: unitPrices.reduce((s, x) => s + x, 0), endPrice: p };
}

/** A trade's total with the realm's market modifier (positive = better for the realm). */
export function tradeTotal(total: number, side: "buy" | "sell", marketPct: number): number {
  if (!marketPct) return total;
  return Math.round(total * (side === "buy" ? 1 - marketPct / 100 : 1 + marketPct / 100));
}

const has = (p: PlayerState, unlock: string, mode: ModeData) => p.research.done.some((n) => nodeUnlocks(mode, n).includes(unlock));
export const hasAbility = (p: PlayerState, mode: ModeData, ability: string) => has(p, `ability:${ability}`, mode);

/** True when the capital is at `target` or a level built from it. */
export function capitalLevelReached(mode: ModeData, current: string | undefined, target: string): boolean {
  const levels = mode.buildings.capital?.levels ?? {};
  let l: string | null | undefined = current;
  for (let i = 0; l && i < 50; i++) {
    if (l === target) return true;
    l = levels[l]?.after;
  }
  return false;
}

function pay(p: PlayerState, cost: Record<string, number>): void {
  for (const [res, v] of Object.entries(cost)) if ((p.resources[res] ?? 0) < v) throw new RuleError("NOT_ENOUGH_RESOURCES", `Not enough ${res}`);
  for (const [res, v] of Object.entries(cost)) p.resources[res] = (p.resources[res] ?? 0) - v;
}

/** Slots of a field: terrain slots + bonus slots + extra slots of finished grand sites. */
export function slotsOf(state: GameState, mode: ModeData, fieldId: FieldId): { total: number; used: number } {
  const field = state.fields[fieldId]!;
  const t = mode.terrain[field.terrain];
  let total = (t?.slots ?? 0) + (t?.bonusSlots ?? 0) + (field.extraSlots ?? 0);
  let used = 0;
  for (const b of field.buildings) {
    const def = mode.buildings[b.typeId];
    if (!def) continue;
    if (def.slot) used += 1;
    if (!b.roundsLeft && typeof def.effect.extraSlots === "number") total += def.effect.extraSlots;
  }
  return { total, used };
}

/** Rounds to build on this field: (build time + terrain delta) × terrain multiplier, rounded up, at least 0. */
export function buildRounds(mode: ModeData, terrain: string, base: number, diplomaticAmbition = false): number {
  const t = mode.terrain[terrain];
  // Diplomatic Ambition: diplomatic buildings (the embassy) take one round less.
  const rounds = Math.max(0, Math.ceil((base + (t?.buildTimeDelta ?? 0)) * (t?.buildTimeMultiplier ?? 1)));
  return diplomaticAmbition ? Math.max(0, rounds - 1) : rounds;
}

/** 0.13.0: a realm's own build-time bonus (faction abilities, research); a build never takes less than 1 round. */
export function ownBuildRounds(state: GameState, mode: ModeData, pid: PlayerId, rounds: number): number {
  if (rounds <= 0) return rounds;
  return Math.max(1, rounds + traitEffect(state, mode, pid, "buildRoundsDelta"));
}

/** Iron Supply, Heavy Goods, Knowledge is Power: goods the realm may buy with research points. */
export function researchPayable(mode: ModeData, p: PlayerState, resourceId: string): boolean {
  if (resourceId === "iron") return hasAbility(p, mode, "iron_supply");
  if (resourceId === "prestige") return hasAbility(p, mode, "knowledge_is_power");
  const def = mode.resources[resourceId];
  return !!def?.market && def.saleOnly && hasAbility(p, mode, "heavy_goods");
}

/**
 * Research points a purchase costs: prestige at a fixed price, market goods at their gold quote converted
 * with `researchPointsPerGold` (null = not tradable).
 */
export function researchTradeQuote(mode: ModeData, price: number | undefined, resourceId: string, amount: number, marketPct: number): TradeQuote | null {
  const rules = mode.rules.abilities;
  if (resourceId === "prestige") {
    const unitPrices = Array.from({ length: amount }, () => rules.prestigeResearchPrice);
    return { unitPrices, total: amount * rules.prestigeResearchPrice, endPrice: 0 };
  }
  const def = mode.resources[resourceId];
  if (!def?.market) return null;
  const q = tradeQuote(price ?? def.market.start, def.market, amount, "buy", mode.rules.economy.market.stepPct);
  const total = tradeTotal(q.total, "buy", marketPct);
  return { ...q, unitPrices: q.unitPrices.map((x) => Math.ceil(x * rules.researchPointsPerGold)), total: Math.ceil(total * rules.researchPointsPerGold) };
}

/** Why `buildingId` cannot be built on the field right now (null = possible). Used by the command and the build panel. */
export function buildBlocker(state: GameState, mode: ModeData, actor: PlayerId, fieldId: FieldId, buildingId: string, checkCost = true): string | null {
  const field = state.fields[fieldId];
  const p = state.players[actor]!;
  if (!field) return "UNKNOWN_FIELD";
  if (field.ownerId !== actor) return "NOT_YOUR_FIELD";
  const def = mode.buildings[buildingId];
  if (!def || NOT_BUILDABLE.has(buildingId)) return "UNKNOWN_BUILDING";
  if (def.effect.onlyInForeignTerritory) return "FOREIGN_ONLY";
  if (def.requires && !p.research.done.includes(def.requires)) return "RESEARCH_REQUIRED";
  const onePerField = ONE_PER_FIELD.has(buildingId) || def.effect.onePerField === true;
  if (onePerField && field.buildings.some((b) => b.typeId === buildingId)) return "ALREADY_BUILT";
  if (ONE_PER_PLAYER.has(buildingId) && state.fieldOrder.some((id) => state.fields[id]!.ownerId === actor && state.fields[id]!.buildings.some((b) => b.typeId === buildingId))) return "ALREADY_BUILT";
  if (def.slot) {
    const s = slotsOf(state, mode, fieldId);
    if (s.used >= s.total) return "NO_SLOT";
  }
  if (checkCost && Object.entries(def.cost).some(([res, v]) => (p.resources[res] ?? 0) < v)) return "NOT_ENOUGH_RESOURCES";
  return null;
}

/** Why the extension cannot be added (null = possible). */
export function extendBlocker(state: GameState, mode: ModeData, actor: PlayerId, fieldId: FieldId, instanceId: string, extensionId: string, checkCost = true): string | null {
  const field = state.fields[fieldId];
  const p = state.players[actor]!;
  if (!field) return "UNKNOWN_FIELD";
  if (field.ownerId !== actor) return "NOT_YOUR_FIELD";
  const inst = field.buildings.find((b) => b.id === instanceId);
  if (!inst) return "UNKNOWN_BUILDING";
  if (inst.roundsLeft) return "UNDER_CONSTRUCTION";
  const ext = mode.buildings[inst.typeId]?.extensions[extensionId];
  if (!ext) return "UNKNOWN_BUILDING";
  if (inst.extensions.includes(extensionId) || (inst.pendingExtensions ?? []).some((e) => e.id === extensionId)) return "ALREADY_BUILT";
  if (inst.extensions.length + (inst.pendingExtensions ?? []).length >= mode.rules.economy.maxExtensions) return "MAX_EXTENSIONS";
  if (ext.requires && !p.research.done.includes(ext.requires)) return "RESEARCH_REQUIRED";
  if (checkCost && Object.entries(ext.cost).some(([res, v]) => (p.resources[res] ?? 0) < v)) return "NOT_ENOUGH_RESOURCES";
  return null;
}

/** Where a research node stands for a player. */
export function researchState(state: GameState, mode: ModeData, actor: PlayerId, nodeId: string): "done" | "pending" | "available" | "TIER_LOCKED" | "EXCLUSIVE_CHOSEN" | "FACTION_ONLY" | "UNKNOWN_NODE" {
  const p = state.players[actor]!;
  if (p.research.done.includes(nodeId)) return "done";
  if (p.research.pending.includes(nodeId)) return "pending";
  const level = capitalOf(state, actor)?.inst.level;
  for (const tier of Object.values(mode.research)) {
    for (const g of Object.values(tier.groups)) {
      if (!g.nodes[nodeId]) continue;
      // 0.12.0: a created faction's own research.
      if (g.factions && !g.factions.includes(p.factionId)) return "FACTION_ONLY";
      if (!capitalLevelReached(mode, level, tier.requires)) return "TIER_LOCKED";
      if (g.exclusive && Object.keys(g.nodes).some((n) => n !== nodeId && (p.research.done.includes(n) || p.research.pending.includes(n)))) return "EXCLUSIVE_CHOSEN";
      return "available";
    }
  }
  return "UNKNOWN_NODE";
}

/** Why the capital cannot start the upgrade to `level` now (null = possible). */
export function capitalUpgradeBlocker(state: GameState, mode: ModeData, actor: PlayerId, level: string, checkCost = true): string | null {
  const p = state.players[actor]!;
  const cap = capitalOf(state, actor);
  const def = mode.buildings.capital?.levels?.[level];
  if (!cap || !def) return "UNKNOWN_BUILDING";
  if (p.capitalUpgrade) return "ALREADY_BUILT";
  if (def.after !== cap.inst.level) return "CAPITAL_LEVEL";
  if (!has(p, `capital:${level}`, mode)) return "RESEARCH_REQUIRED";
  if (checkCost && Object.entries(def.cost).some(([res, v]) => (p.resources[res] ?? 0) < v)) return "NOT_ENOUGH_RESOURCES";
  return null;
}

/** Research points a node costs (0 for unknown ids). */
export function researchCost(mode: ModeData, nodeId: string): number {
  for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) if (g.nodes[nodeId]) return g.nodes[nodeId]!.cost;
  return 0;
}

/** 0.13.0: what a node costs and in which resource (its own `currency`, else the mode's research currency). */
export function researchPrice(mode: ModeData, nodeId: string): { resource: string; amount: number } {
  for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) {
    const n = g.nodes[nodeId];
    if (n) return { resource: n.currency ?? researchCurrency(mode), amount: n.cost };
  }
  return { resource: researchCurrency(mode), amount: 0 };
}

/** Applies an economy command to an already cloned state (called by applyCommand). */
export function applyEconomyCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: EconomyCommand, _events: GameEvent[]): void {
  const p = state.players[actor]!;
  const ownField = (id: FieldId) => {
    const f = state.fields[id];
    if (!f) throw new RuleError("UNKNOWN_FIELD");
    if (f.ownerId !== actor) throw new RuleError("NOT_YOUR_FIELD");
    return f;
  };
  switch (cmd.type) {
    case "build": {
      const blocker = buildBlocker(state, mode, actor, cmd.fieldId, cmd.buildingId, false);
      if (blocker) throw new RuleError(blocker);
      const def = mode.buildings[cmd.buildingId]!;
      pay(p, def.cost);
      const field = state.fields[cmd.fieldId]!;
      const rounds = ownBuildRounds(state, mode, actor, buildRounds(mode, field.terrain, def.buildTime, cmd.buildingId === "embassy" && hasAbility(p, mode, "diplomatic_ambition")));
      field.buildings.push({ id: newBuildingId(state), typeId: cmd.buildingId, extensions: [], ...(rounds > 0 ? { roundsLeft: rounds } : {}) });
      break;
    }
    case "extend": {
      const blocker = extendBlocker(state, mode, actor, cmd.fieldId, cmd.instanceId, cmd.extensionId, false);
      if (blocker) throw new RuleError(blocker);
      const field = state.fields[cmd.fieldId]!;
      const inst = field.buildings.find((b) => b.id === cmd.instanceId)!;
      const ext = mode.buildings[inst.typeId]!.extensions[cmd.extensionId]!;
      pay(p, ext.cost);
      const rounds = ownBuildRounds(state, mode, actor, buildRounds(mode, field.terrain, ext.buildTime ?? mode.rules.economy.extensionBuildTime));
      if (rounds > 0) (inst.pendingExtensions ??= []).push({ id: cmd.extensionId, roundsLeft: rounds });
      else inst.extensions.push(cmd.extensionId);
      break;
    }
    case "demolish": {
      const field = ownField(cmd.fieldId);
      const inst = field.buildings.find((b) => b.id === cmd.instanceId);
      if (!inst) throw new RuleError("UNKNOWN_BUILDING");
      if (cmd.extensionId) {
        inst.extensions = inst.extensions.filter((e) => e !== cmd.extensionId);
        inst.pendingExtensions = (inst.pendingExtensions ?? []).filter((e) => e.id !== cmd.extensionId);
        inst.off = (inst.off ?? []).filter((k) => k !== cmd.extensionId);
      } else {
        if (inst.typeId === "capital" || inst.typeId === "settlement") throw new RuleError("CANNOT_DEMOLISH");
        field.buildings = field.buildings.filter((b) => b.id !== inst.id);
      }
      break;
    }
    case "setStaffed": {
      const field = ownField(cmd.fieldId);
      const inst = field.buildings.find((b) => b.id === cmd.instanceId);
      if (!inst || (cmd.key !== "self" && !inst.extensions.includes(cmd.key))) throw new RuleError("UNKNOWN_BUILDING");
      const off = new Set(inst.off ?? []);
      if (cmd.on) off.delete(cmd.key);
      else off.add(cmd.key);
      inst.off = [...off];
      break;
    }
    case "upgradeCapital": {
      const blocker = capitalUpgradeBlocker(state, mode, actor, cmd.level, false);
      if (blocker) throw new RuleError(blocker);
      const cap = capitalOf(state, actor)!;
      const level = mode.buildings.capital!.levels![cmd.level]!;
      pay(p, level.cost);
      const rounds = ownBuildRounds(state, mode, actor, mode.rules.economy.capitalUpgradeTime);
      if (rounds > 0) p.capitalUpgrade = { level: cmd.level, roundsLeft: rounds };
      else cap.inst.level = cmd.level;
      break;
    }
    case "research": {
      const st = researchState(state, mode, actor, cmd.nodeId);
      if (st === "done" || st === "pending") throw new RuleError("ALREADY_RESEARCHED");
      if (st !== "available") throw new RuleError(st);
      const price = researchPrice(mode, cmd.nodeId);
      pay(p, { [price.resource]: price.amount });
      p.research.pending.push(cmd.nodeId);
      break;
    }
    case "road": {
      const field = ownField(cmd.fieldId);
      if (cmd.build) {
        if (!has(p, "road", mode)) throw new RuleError("RESEARCH_REQUIRED");
        if (field.road) throw new RuleError("ALREADY_BUILT");
        const roadPct = realmMods(state, mode, actor).roadCostPct;
        pay(p, Object.fromEntries(Object.entries(mode.buildings.road?.cost ?? {}).map(([k, v]) => [k, Math.ceil(v * (1 + roadPct / 100))])));
        field.road = true;
      } else field.road = false;
      break;
    }
    case "trade": {
      if (marketBarred(state, actor)) throw new RuleError("MARKET_BARRED", "Rumors keep you off the world market");
      if (!Number.isInteger(cmd.amount) || cmd.amount < 1) throw new RuleError("BAD_AMOUNT");
      if (cmd.pay === "research_points") {
        if (cmd.side !== "buy" || !researchPayable(mode, p, cmd.resourceId)) throw new RuleError("ABILITY_LOCKED", "Research the matching ability first");
        const q = researchTradeQuote(mode, state.market[cmd.resourceId], cmd.resourceId, cmd.amount, realmMods(state, mode, actor).marketPct)!;
        if ((p.resources.research_points ?? 0) < q.total) throw new RuleError("NOT_ENOUGH_RESOURCES");
        p.resources.research_points = (p.resources.research_points ?? 0) - q.total;
        p.resources[cmd.resourceId] = (p.resources[cmd.resourceId] ?? 0) + cmd.amount;
        if (mode.resources[cmd.resourceId]?.market) state.market[cmd.resourceId] = q.endPrice;
        break;
      }
      const def = mode.resources[cmd.resourceId];
      if (!def?.market) throw new RuleError("NOT_TRADABLE");
      if (cmd.side === "buy" && def.saleOnly) throw new RuleError("SALE_ONLY");
      const price = state.market[cmd.resourceId] ?? def.market.start;
      const influence = cmd.side === "sell" && hasAbility(p, mode, "market_influence") ? 4 : 0;
      const q = tradeQuote(price, def.market, cmd.amount, cmd.side, mode.rules.economy.market.stepPct, influence);
      q.total = tradeTotal(q.total, cmd.side, realmMods(state, mode, actor).marketPct);
      if (cmd.side === "buy") {
        if ((p.resources.gold ?? 0) < q.total) throw new RuleError("NOT_ENOUGH_GOLD");
        p.resources.gold = (p.resources.gold ?? 0) - q.total;
        p.resources[cmd.resourceId] = (p.resources[cmd.resourceId] ?? 0) + cmd.amount;
        // Diversion: part of the gold other realms spend on the market flows to the holders.
        const holders = Object.values(state.players).filter((o) => o.id !== actor && !o.eliminated && hasAbility(o, mode, "diversion"));
        if (holders.length > 0) {
          const share = Math.floor((q.total * mode.rules.abilities.diversionPct) / 100 / holders.length);
          for (const o of holders) o.resources.gold = (o.resources.gold ?? 0) + share;
        }
      } else {
        if ((p.resources[cmd.resourceId] ?? 0) < cmd.amount) throw new RuleError("NOT_ENOUGH_RESOURCES");
        p.resources[cmd.resourceId] = (p.resources[cmd.resourceId] ?? 0) - cmd.amount;
        p.resources.gold = (p.resources.gold ?? 0) + q.total;
      }
      state.market[cmd.resourceId] = q.endPrice;
      break;
    }
  }
}
