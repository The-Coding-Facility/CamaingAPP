import type { ModeData, TreatyDef } from "@warforge/modes";
import { newId } from "./army.js";
import { nodeUnlocks } from "./economy.js";
import { checkNegotiationOffer, embassyIn, embassyReady, openNegotiationsBetween, treatyExtension } from "./embassies.js";
import { RuleError } from "./errors.js";
import type { GameEvent, GameState, Offer, PlayerId, TreatyKind } from "./types.js";

export type DiplomacyCommand =
  | { type: "proposeTreaty"; to: PlayerId; kind: TreatyKind }
  | { type: "proposeSwap"; to: PlayerId; give: Record<string, number>; get: Record<string, number> }
  | { type: "answerOffer"; offerId: string; accept: boolean }
  | { type: "withdrawOffer"; offerId: string }
  | { type: "cancelTreaty"; treatyId: string }
  | { type: "sendResources"; to: PlayerId; resources: Record<string, number> }
  | { type: "openNegotiations"; to: PlayerId };

export const DIPLOMACY_COMMANDS = new Set<string>(["proposeTreaty", "proposeSwap", "answerOffer", "withdrawOffer", "cancelTreaty", "sendResources", "openNegotiations"]);

export interface Relation {
  noAttack: boolean;
  passage: boolean;
  sharedVision: boolean;
  sharedVictory: boolean;
  trade: boolean;
}

const NONE: Relation = { noAttack: false, passage: false, sharedVision: false, sharedVictory: false, trade: false };

const isActive = (state: GameState, t: { endsRound: number | null }) => t.endsRound === null || state.round <= t.endsRound;
const between = (parties: [PlayerId, PlayerId], a: PlayerId, b: PlayerId) => (parties[0] === a && parties[1] === b) || (parties[0] === b && parties[1] === a);

/** What two realms' treaties (and teams) allow them (spec §9.17). */
export function relation(state: GameState, mode: ModeData, a: PlayerId, b: PlayerId): Relation {
  if (a === b) return { noAttack: true, passage: true, sharedVision: true, sharedVictory: true, trade: true };
  const r = { ...NONE };
  const pa = state.players?.[a];
  const pb = state.players?.[b];
  if (state.settings?.teams && pa?.team && pa.team === pb?.team) return { noAttack: true, passage: true, sharedVision: true, sharedVictory: true, trade: true };
  for (const t of state.diplomacy?.treaties ?? []) {
    if (!between(t.parties, a, b) || !isActive(state, t)) continue;
    const def: TreatyDef = mode.diplomacy.treaties[t.kind];
    r.noAttack ||= def.noAttack;
    r.passage ||= def.passage;
    r.sharedVision ||= def.sharedVision;
    r.sharedVictory ||= def.sharedVictory;
    r.trade ||= def.trade;
  }
  return r;
}

/** Realms that may fight each other (a different owner without a no-attack treaty or team). */
export const hostile = (state: GameState, mode: ModeData, a: PlayerId, b: PlayerId) => a !== b && !relation(state, mode, a, b).noAttack;

/** Other realms with the given relation to `pid`. */
export function partnersOf(state: GameState, mode: ModeData, pid: PlayerId, key: keyof Relation): PlayerId[] {
  return Object.keys(state.players ?? {}).filter((o) => o !== pid && relation(state, mode, pid, o)[key]);
}

/** Why `pid` cannot propose this treaty to `to`, or null. */
export function treatyBlocker(state: GameState, mode: ModeData, pid: PlayerId, to: PlayerId, kind: TreatyKind, byHost = false): string | null {
  const def = mode.diplomacy.treaties[kind];
  if (!def) return "UNKNOWN_TREATY";
  if (pid === to) return "SELF";
  const other = state.players[to];
  if (!other || other.eliminated || !state.players[pid]) return "UNKNOWN_PLAYER";
  if (state.diplomacy.treaties.some((t) => t.kind === kind && between(t.parties, pid, to) && isActive(state, t))) return "ALREADY";
  if (state.diplomacy.offers.some((o) => o.kind === kind && between([o.from, o.to], pid, to))) return "ALREADY";
  if (byHost) return null;
  if (def.advanced && !state.settings.advancedDiplomacy) return "ADVANCED_DIPLOMACY_OFF";
  if (def.requires && !state.players[pid]!.research.done.some((n) => nodeUnlocks(mode, n).includes(def.requires!))) return "RESEARCH_NEEDED";
  // Advanced diplomacy (0.7.0): a treaty that an embassy extension grants needs the proposer's embassy with it.
  const ext = state.settings.advancedDiplomacy ? treatyExtension(mode, kind) : null;
  if (ext) {
    const e = embassyIn(state.diplomacy.embassies, pid, to);
    if (!e || !embassyReady(e, state.round) || !e.extensions.includes(ext)) return "EMBASSY_NEEDED";
  }
  return null;
}

function checkGoods(state: GameState, pid: PlayerId, goods: Record<string, number>): void {
  const entries = Object.entries(goods);
  if (entries.length === 0 || entries.some(([, v]) => !Number.isInteger(v) || v < 1)) throw new RuleError("BAD_AMOUNT");
  const p = state.players[pid]!;
  if (entries.some(([res, v]) => (p.resources[res] ?? 0) < v)) throw new RuleError("NOT_ENOUGH_RESOURCES");
}
const take = (state: GameState, pid: PlayerId, goods: Record<string, number>) => {
  for (const [res, v] of Object.entries(goods)) state.players[pid]!.resources[res] = (state.players[pid]!.resources[res] ?? 0) - v;
};
const give = (state: GameState, pid: PlayerId, goods: Record<string, number>) => {
  for (const [res, v] of Object.entries(goods)) state.players[pid]!.resources[res] = (state.players[pid]!.resources[res] ?? 0) + v;
};
function ship(state: GameState, mode: ModeData, from: PlayerId, to: PlayerId, resources: Record<string, number>): void {
  state.diplomacy.shipments.push({ id: newId(state, "h"), from, to, resources, arrivesRound: state.round + mode.diplomacy.arrivalRounds });
}

/** Creates an offer; host offers arrive at once. Mutates `state`. */
export function createOffer(state: GameState, mode: ModeData, offer: Omit<Offer, "id" | "arrivesRound">, events: GameEvent[]): Offer {
  const o: Offer = { ...offer, id: newId(state, "o"), arrivesRound: offer.byHost ? state.round : state.round + mode.diplomacy.arrivalRounds };
  state.diplomacy.offers.push(o);
  if (o.arrivesRound <= state.round) events.push({ round: state.round, kind: "offerArrived", visibleTo: [o.to], data: { offerId: o.id, from: o.from, kind: o.kind } });
  return o;
}

/** Applies a diplomacy command of `actor`. Mutates `state`. */
export function applyDiplomacyCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: DiplomacyCommand, events: GameEvent[]): void {
  switch (cmd.type) {
    case "proposeTreaty": {
      const blocker = treatyBlocker(state, mode, actor, cmd.to, cmd.kind);
      if (blocker) throw new RuleError(blocker);
      createOffer(state, mode, { from: actor, to: cmd.to, kind: cmd.kind, byHost: false }, events);
      break;
    }
    case "openNegotiations": {
      checkNegotiationOffer(state, mode, actor, cmd.to);
      createOffer(state, mode, { from: actor, to: cmd.to, kind: "negotiations", byHost: false }, events);
      break;
    }
    case "proposeSwap": {
      if (!state.players[cmd.to] || cmd.to === actor) throw new RuleError("UNKNOWN_PLAYER");
      if (!relation(state, mode, actor, cmd.to).trade) throw new RuleError("NO_TRADE_AGREEMENT");
      checkGoods(state, actor, cmd.give);
      if (Object.entries(cmd.get).length === 0 || Object.values(cmd.get).some((v) => !Number.isInteger(v) || v < 1)) throw new RuleError("BAD_AMOUNT");
      take(state, actor, cmd.give); // held until the answer
      createOffer(state, mode, { from: actor, to: cmd.to, kind: "swap", give: cmd.give, get: cmd.get, byHost: false }, events);
      break;
    }
    case "answerOffer": {
      const o = state.diplomacy.offers.find((x) => x.id === cmd.offerId);
      if (!o) throw new RuleError("UNKNOWN_OFFER");
      if (o.to !== actor) throw new RuleError("NOT_YOURS");
      if (o.arrivesRound > state.round) throw new RuleError("NOT_ARRIVED", "The diplomat has not arrived yet");
      if (cmd.accept) {
        if (o.kind === "swap") {
          checkGoods(state, actor, o.get!);
          take(state, actor, o.get!);
          ship(state, mode, o.from, o.to, o.give!);
          ship(state, mode, o.to, o.from, o.get!);
        } else if (o.kind === "negotiations") {
          openNegotiationsBetween(state, o.from, o.to);
        } else if (!state.diplomacy.treaties.some((t) => t.kind === o.kind && between(t.parties, o.from, o.to) && isActive(state, t))) {
          state.diplomacy.treaties.push({ id: newId(state, "t"), kind: o.kind, parties: [o.from, o.to], since: state.round, endsRound: null });
          events.push({ round: state.round, kind: "treatyMade", visibleTo: [o.from, o.to], data: { kind: o.kind, parties: [o.from, o.to] } });
        }
      } else if (o.kind === "swap") give(state, o.from, o.give!);
      state.diplomacy.offers = state.diplomacy.offers.filter((x) => x.id !== o.id);
      events.push({ round: state.round, kind: "offerAnswered", visibleTo: [o.from, o.to], data: { offerId: o.id, kind: o.kind, accepted: cmd.accept, from: o.from, to: o.to } });
      break;
    }
    case "withdrawOffer": {
      const o = state.diplomacy.offers.find((x) => x.id === cmd.offerId);
      if (!o) throw new RuleError("UNKNOWN_OFFER");
      if (o.from !== actor) throw new RuleError("NOT_YOURS");
      if (o.kind === "swap") give(state, o.from, o.give!);
      state.diplomacy.offers = state.diplomacy.offers.filter((x) => x.id !== o.id);
      break;
    }
    case "cancelTreaty": {
      const t = state.diplomacy.treaties.find((x) => x.id === cmd.treatyId);
      if (!t) throw new RuleError("UNKNOWN_TREATY");
      if (!t.parties.includes(actor)) throw new RuleError("NOT_YOURS");
      if (t.endsRound !== null) throw new RuleError("ALREADY_CANCELLED");
      t.endsRound = state.round + mode.diplomacy.treaties[t.kind].noticeRounds - (mode.diplomacy.treaties[t.kind].noticeRounds === 0 ? 1 : 0);
      if (t.endsRound < state.round) state.diplomacy.treaties = state.diplomacy.treaties.filter((x) => x.id !== t.id);
      events.push({ round: state.round, kind: "treatyCancelled", visibleTo: [...t.parties], data: { kind: t.kind, by: actor, endsRound: Math.max(t.endsRound, state.round - 1) } });
      break;
    }
    case "sendResources": {
      if (!state.players[cmd.to] || cmd.to === actor) throw new RuleError("UNKNOWN_PLAYER");
      if (!relation(state, mode, actor, cmd.to).trade) throw new RuleError("NO_TRADE_AGREEMENT");
      checkGoods(state, actor, cmd.resources);
      take(state, actor, cmd.resources);
      ship(state, mode, actor, cmd.to, cmd.resources);
      break;
    }
  }
}

/** Round start: shipments arrive, offers arrive, noticed treaties end. Mutates `state`. */
export function runDiplomacy(state: GameState, events: GameEvent[]): void {
  for (const sh of state.diplomacy.shipments.filter((x) => x.arrivesRound <= state.round)) {
    give(state, sh.to, sh.resources);
    events.push({ round: state.round, kind: "shipmentArrived", visibleTo: [sh.to, sh.from], data: { from: sh.from, to: sh.to, resources: sh.resources } });
  }
  state.diplomacy.shipments = state.diplomacy.shipments.filter((x) => x.arrivesRound > state.round);
  for (const o of state.diplomacy.offers) {
    if (o.arrivesRound === state.round) events.push({ round: state.round, kind: "offerArrived", visibleTo: [o.to], data: { offerId: o.id, from: o.from, kind: o.kind } });
  }
  for (const t of state.diplomacy.treaties.filter((x) => !isActive(state, x))) {
    events.push({ round: state.round, kind: "treatyEnded", visibleTo: [...t.parties], data: { kind: t.kind, parties: t.parties } });
  }
  state.diplomacy.treaties = state.diplomacy.treaties.filter((x) => isActive(state, x));
}
