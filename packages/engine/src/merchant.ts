import type { ModeData } from "@warforge/modes";
import { newId } from "./army.js";
import { RuleError } from "./errors.js";
import { nextInt } from "./rng.js";
import type { GameEvent, GameState, MerchantLine, MerchantOffer, PlayerId } from "./types.js";

/** Random picks without repeats. */
function pickSome<T>(state: GameState, list: T[], n: number): T[] {
  const pool = [...list];
  const out: T[] = [];
  while (pool.length > 0 && out.length < n) out.push(pool.splice(nextInt(state.rng, 0, pool.length - 1), 1)[0]!);
  return out;
}

/**
 * A merchant for the winner of a big battle (spec §9.18): random type A (resources at half market price),
 * B (item list, only when it has items) or C (prestige / research points at half price). Expires when the next round ends.
 */
export function offerMerchant(state: GameState, mode: ModeData, playerId: PlayerId, events: GameEvent[], only?: MerchantOffer["type"]): MerchantOffer {
  const m = mode.merchants;
  const types: MerchantOffer["type"][] = ["A", ...(m.items.length > 0 ? (["B"] as const) : []), "C"];
  const type = only ?? types[nextInt(state.rng, 0, types.length - 1)]!;
  const lines: MerchantLine[] = [];
  const priceOf = (res: string, factor: number) => Math.max(1, Math.round((state.market[res] ?? m.basePrices[res] ?? mode.resources[res]?.market?.start ?? 10) * factor));
  if (type === "A") {
    for (const res of pickSome(state, m.types.A.goods, m.types.A.maxOffers)) lines.push({ id: newId(state, "l"), resourceId: res, price: priceOf(res, m.types.A.priceFactor), left: m.types.A.maxPerOffer });
  } else if (type === "C") {
    for (const res of pickSome(state, m.types.C.goods, m.types.C.offers)) lines.push({ id: newId(state, "l"), resourceId: res, price: priceOf(res, m.types.C.priceFactor), left: m.types.C.maxPerOffer });
  } else {
    const offered = m.items.filter((it) => nextInt(state.rng, 1, 100) <= it.chance);
    const chosen = pickSome(state, offered.length > 0 ? offered : m.items, m.types.B.maxOffers);
    for (const it of chosen) lines.push({ id: newId(state, "l"), item: { name: it.name, description: it.description, equippableFor: [...it.equippableFor] }, price: it.cost, left: 1 });
  }
  const offer: MerchantOffer = { id: newId(state, "o"), playerId, type, expiresRound: state.round + 1, lines };
  state.merchants.push(offer);
  events.push({ round: state.round, kind: "merchant", visibleTo: [playerId], data: { offerId: offer.id, type } });
  return offer;
}

/** Buys from a merchant offer: resources go to the stock, items to the armory. Purchases are logged. */
export function merchantBuy(state: GameState, playerId: PlayerId, offerId: string, lineId: string, amount: number, events: GameEvent[]): void {
  const offer = state.merchants.find((o) => o.id === offerId && o.playerId === playerId);
  if (!offer) throw new RuleError("UNKNOWN_OFFER");
  const line = offer.lines.find((l) => l.id === lineId);
  if (!line) throw new RuleError("UNKNOWN_OFFER");
  if (!Number.isInteger(amount) || amount < 1 || amount > line.left) throw new RuleError("BAD_AMOUNT");
  const p = state.players[playerId]!;
  const total = line.price * amount;
  if ((p.resources.gold ?? 0) < total) throw new RuleError("NOT_ENOUGH_GOLD");
  p.resources.gold = (p.resources.gold ?? 0) - total;
  line.left -= amount;
  if (line.resourceId) p.resources[line.resourceId] = (p.resources[line.resourceId] ?? 0) + amount;
  if (line.item) p.items.push(structuredClone(line.item));
  events.push({ round: state.round, kind: "merchantPurchase", visibleTo: [playerId], data: { offerId, resourceId: line.resourceId ?? null, item: line.item?.name ?? null, amount, total } });
}

/** Offers whose last round has ended disappear. */
export function expireMerchants(state: GameState): void {
  state.merchants = state.merchants.filter((o) => o.expiresRound > state.round);
}
