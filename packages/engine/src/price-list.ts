import type { ModeData } from "@warforge/modes";
import { itemsForFaction, type PriceList } from "@warforge/shared";
import { newId } from "./army.js";
import { RuleError } from "./errors.js";
import type { GameEvent, GameState, Gear, PlayerId } from "./types.js";
import { traitEffect } from "./army.js";

/** 0.12.0: items picked from the campaign's price list (count per item). */
export type ItemPick = { itemId: string; count: number };

/** The items a realm may buy (none without a price list). */
export function itemsOf(state: GameState, mode: ModeData, pid: PlayerId) {
  if (!state.priceList) return [];
  // 0.13.0: some factions may buy what is meant for others.
  if (traitEffect(state, mode, pid, "anyFactionItems") > 0) return state.priceList.items;
  const factionId = state.players[pid]?.factionId ?? "";
  const f = mode.factions[factionId];
  return itemsForFaction(state.priceList, { id: factionId, names: f ? [f.name.en, f.name.de] : [] });
}

/** What the picks cost and the equipment they become; refuses unknown items and other factions' items. */
export function priceOf(state: GameState, mode: ModeData, pid: PlayerId, picks: ItemPick[] | undefined): { cost: number; gear: Gear[] } {
  if (!picks || picks.length === 0) return { cost: 0, gear: [] };
  if (!state.priceList) throw new RuleError("NO_PRICE_LIST");
  const allowed = new Set(itemsOf(state, mode, pid).map((i) => i.id));
  let cost = 0;
  const gear: Gear[] = [];
  for (const pick of picks.slice(0, 20)) {
    const item = state.priceList.items.find((i) => i.id === pick.itemId);
    if (!item) throw new RuleError("UNKNOWN_ITEM");
    if (!allowed.has(item.id)) throw new RuleError("NOT_FOR_FACTION");
    if (!Number.isInteger(pick.count) || pick.count < 1 || pick.count > 99) throw new RuleError("BAD_SOLDIER");
    cost += item.cost * pick.count;
    const details = [...Object.entries(item.values).map(([k, v]) => `${k}: ${v}`), ...(item.keywords.length > 0 ? [item.keywords.join(", ")] : [])];
    gear.push({ name: pick.count > 1 ? `${item.name} ×${pick.count}` : item.name, description: details.join(" · ").slice(0, 300) });
  }
  return { cost, gear };
}

/** The host changes the list during a campaign: it takes effect at the next round change. */
export function setPriceList(state: GameState, list: PriceList | null, events: GameEvent[]): void {
  state.pendingPriceList = { list };
  events.push({ round: state.round, kind: "priceListPending", visibleTo: "all", data: {} });
}

/** At the round change: a waiting list takes effect, and everybody reads it in the chat. */
export function applyPendingPriceList(state: GameState, events: GameEvent[]): void {
  if (!state.pendingPriceList) return;
  state.priceList = state.pendingPriceList.list;
  delete state.pendingPriceList;
  const seq = (state.messages.at(-1)?.seq ?? 0) + 1;
  state.messages.push({ id: newId(state, "m"), round: state.round, seq, from: "host", channel: "proclamation", to: null, text: "", notice: "priceListUpdated" });
  events.push({ round: state.round, kind: "priceListUpdated", visibleTo: "all", data: {} });
}
