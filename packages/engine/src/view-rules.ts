import type { ModeData } from "@warforge/modes";
import { recruitBlocker, recruitRounds, type NewSoldier } from "./army-commands.js";
import { buildBlocker, capitalUpgradeBlocker, extendBlocker, hasAbility, researchState, researchTradeQuote, slotsOf, tradeQuote, tradeTotal, type TradeQuote } from "./economy-commands.js";
import { operationBlocker } from "./operations.js";
import type { PlayerView } from "./project.js";
import { buildShipsBlocker } from "./supply-ships.js";
import { foundBlocker } from "./wagon.js";
import type { BuildingInstance, FieldId, GameState } from "./types.js";

const HOST = "\u0000host";

/**
 * The part of the game state a player can see of themselves, shaped so the engine's own rule checks run on it.
 * Own fields carry full buildings; the checks only read the actor's fields and player data.
 */
function stateOfView(view: PlayerView): { state: GameState; actor: string } {
  const actor = view.me?.id ?? HOST;
  const fields: GameState["fields"] = {};
  for (const f of view.fields) {
    fields[f.id] = {
      id: f.id,
      q: f.q,
      r: f.r,
      terrain: f.terrain,
      ownerId: f.ownerId === "unknown" ? null : f.ownerId,
      road: f.road ?? false,
      camp: f.camp ?? false,
      buildings: f.ownerId === actor ? ((f.buildings ?? []) as BuildingInstance[]) : [],
      // 0.10.0: operations already done here and slots they added (own fields).
      ...(f.opsDone ? { opsDone: f.opsDone } : {}),
      ...(f.extraSlots ? { extraSlots: f.extraSlots } : {}),
    } as GameState["fields"][string];
  }
  const players = view.me ? { [actor]: view.me } : {};
  const forces = Object.fromEntries(view.forces.filter((f) => f.ownerId === actor && f.soldiers).map((f) => [f.id, { id: f.id, ownerId: f.ownerId, name: f.name ?? "", kind: f.kind, fieldId: f.fieldId, soldiers: f.soldiers!, plannedPath: f.plannedPath ?? [], movesThisRound: f.movesThisRound ?? 0, supply: f.supply ?? {} }]));
  const recruitments = view.me?.recruitments ?? [];
  const merges = view.me?.merges ?? [];
  // Embassies bind staff (0.7.0): the viewer's own are in its view.
  const diplomacy = { embassies: view.diplomacy.embassies ?? [], negotiations: view.diplomacy.negotiations ?? [] };
  const operations = view.me?.operations ?? [];
  return { state: { fields, fieldOrder: view.fields.map((f) => f.id), players, forces, recruitments, merges, diplomacy, operations } as unknown as GameState, actor };
}

/** Why the viewer cannot build `buildingId` on the field (null = possible). */
export function viewBuildBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, buildingId: string, checkCost = true): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return buildBlocker(state, mode, actor, fieldId, buildingId, checkCost);
}

/** Why the viewer cannot add the extension (null = possible). */
export function viewExtendBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, instanceId: string, extensionId: string, checkCost = true): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return extendBlocker(state, mode, actor, fieldId, instanceId, extensionId, checkCost);
}

/** Where a research node stands for the viewer. */
export function viewResearchState(view: PlayerView, mode: ModeData, nodeId: string): ReturnType<typeof researchState> {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "TIER_LOCKED";
  return researchState(state, mode, actor, nodeId);
}

/** Building slots of one of the viewer's fields. */
export function viewSlots(view: PlayerView, mode: ModeData, fieldId: FieldId): { total: number; used: number } {
  return slotsOf(stateOfView(view).state, mode, fieldId);
}

/** Why the viewer cannot start the capital upgrade to `level` (null = possible). */
export function viewCapitalUpgradeBlocker(view: PlayerView, mode: ModeData, level: string, checkCost = true): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "UNKNOWN_BUILDING";
  return capitalUpgradeBlocker(state, mode, actor, level, checkCost);
}

/** What a market trade would cost or bring the viewer right now (null = not tradable). Same math as the trade command. */
export function viewTradeQuote(view: PlayerView, mode: ModeData, resourceId: string, amount: number, side: "buy" | "sell", pay: "gold" | "research_points" = "gold"): TradeQuote | null {
  if (pay === "research_points") return side === "buy" ? researchTradeQuote(mode, view.market.prices[resourceId], resourceId, amount, view.me?.mods?.marketPct ?? 0) : null;
  const def = mode.resources[resourceId];
  if (!def?.market) return null;
  const price = view.market.prices[resourceId] ?? def.market.start;
  const influence = side === "sell" && view.me && hasAbility(view.me, mode, "market_influence") ? 4 : 0;
  const q = tradeQuote(price, def.market, amount, side, mode.rules.economy.market.stepPct, influence);
  // Decrees such as Trade promotion change what the realm pays or gets (same as the trade command).
  return { ...q, total: tradeTotal(q.total, side, view.me?.mods?.marketPct ?? 0) };
}

/** Why the viewer cannot recruit this soldier at this site (null = possible). Same checks as the command. */
export function viewRecruitBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, siteId: string, soldier: NewSoldier): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_A_SITE";
  return recruitBlocker(state, mode, actor, fieldId, siteId, soldier);
}

/** Rounds a recruitment would take for the viewer. */
export function viewRecruitRounds(view: PlayerView, mode: ModeData, soldier: Pick<NewSoldier, "kind" | "typeId" | "points">): number {
  const { state, actor } = stateOfView(view);
  return recruitRounds(state, mode, actor, soldier);
}

/** Why the viewer cannot start the operation on the field (0.10.0; null = possible). */
export function viewOperationBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, operationId: string): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return operationBlocker(state, mode, actor, fieldId, operationId);
}

/** Why the viewer cannot order `count` food ships on the field (0.10.0; null = possible). */
export function viewShipsBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, count: number): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return buildShipsBlocker(state, mode, actor, fieldId, count);
}

/** Why the viewer's wagon cannot found the capital on the field (0.10.0; null = possible). Foreign forces it sees count. */
export function viewFoundBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "CANNOT_FOUND";
  if (view.forces.some((f) => f.fieldId === fieldId && f.ownerId !== actor)) return "CANNOT_FOUND";
  return foundBlocker(state, mode, actor, fieldId);
}
