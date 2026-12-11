import type { ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import type { GameState, Negotiation, PlayerId } from "./types.js";

const pair = (parties: [PlayerId, PlayerId], a: PlayerId, b: PlayerId) => (parties[0] === a && parties[1] === b) || (parties[0] === b && parties[1] === a);

/** True while realms `a` and `b` have negotiations open (0.7.0). */
export function negotiating(d: { negotiations: Negotiation[] }, a: PlayerId, b: PlayerId): boolean {
  return d.negotiations.some((n) => pair(n.parties, a, b));
}

/** Why `pid` cannot offer negotiations to `to`, or null. */
export function negotiationBlocker(state: GameState, pid: PlayerId, to: PlayerId): string | null {
  if (pid === to) return "SELF";
  const other = state.players[to];
  if (!other || other.eliminated || !state.players[pid]) return "UNKNOWN_PLAYER";
  if (!state.settings.advancedDiplomacy) return "ADVANCED_DIPLOMACY_OFF";
  if (negotiating(state.diplomacy, pid, to)) return "ALREADY";
  if (state.diplomacy.offers.some((o) => o.kind === "negotiations" && (pair([o.from, o.to], pid, to)))) return "ALREADY";
  return null;
}

/** An accepted negotiations offer: opens negotiations unless they already stand (both realms offered each other). */
export function openNegotiationsBetween(state: GameState, a: PlayerId, b: PlayerId): void {
  if (!negotiating(state.diplomacy, a, b)) state.diplomacy.negotiations.push({ parties: [a, b], since: state.round });
}

/** Throws the refusal for an offer of negotiations. */
export function checkNegotiationOffer(state: GameState, _mode: ModeData, pid: PlayerId, to: PlayerId): void {
  const blocker = negotiationBlocker(state, pid, to);
  if (blocker) throw new RuleError(blocker);
}
