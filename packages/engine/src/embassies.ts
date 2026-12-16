import type { ModeData } from "@warforge/modes";
import { knowsAbility } from "./abilities.js";
import { armyPopulation, newId } from "./army.js";
import { buildRounds, ownBuildRounds } from "./economy-commands.js";
import { RuleError } from "./errors.js";
import type { Embassy, FieldId, GameEvent, GameState, Negotiation, PlayerId } from "./types.js";
import { visibleFieldIds } from "./vision.js";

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

export type EmbassyCommand =
  | { type: "buildEmbassy"; hostId: PlayerId; fieldId: FieldId }
  | { type: "buildEmbassyExtension"; embassyId: string; extensionId: string }
  | { type: "expelEmbassy"; embassyId: string };

export const EMBASSY_COMMANDS = new Set<string>(["buildEmbassy", "buildEmbassyExtension", "expelEmbassy"]);

const EMBASSY = "embassy";
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** An embassy is finished from its ready round on. */
export const embassyReady = (e: Pick<Embassy, "readyRound">, round: number) => round >= e.readyRound;

/** The embassy `ownerId` keeps in `hostId`'s realm, if any. */
export const embassyIn = (list: Embassy[], ownerId: PlayerId, hostId: PlayerId) => list.find((e) => e.ownerId === ownerId && e.hostId === hostId);

/** The embassy extension that grants this treaty kind (`effect.treaty`), or null. */
export function treatyExtension(mode: ModeData, kind: string): string | null {
  for (const [id, ext] of Object.entries(mode.buildings[EMBASSY]?.extensions ?? {})) if (ext.effect.treaty === kind) return id;
  return null;
}

/** Population bound as staff in the realm's embassies (also while they are built). */
export function embassyStaff(state: GameState, mode: ModeData, pid: PlayerId): number {
  const def = mode.buildings[EMBASSY];
  if (!def) return 0;
  let sum = 0;
  for (const e of state.diplomacy.embassies) {
    if (e.ownerId !== pid) continue;
    sum += num(def.upkeep.population);
    for (const x of e.extensions) sum += num(def.extensions[x]?.upkeep.population);
  }
  return sum;
}

const canPay = (state: GameState, pid: PlayerId, cost: Record<string, number>) => Object.entries(cost).every(([res, v]) => (state.players[pid]!.resources[res] ?? 0) >= v);
const pay = (state: GameState, pid: PlayerId, cost: Record<string, number>) => {
  const r = state.players[pid]!.resources;
  for (const [res, v] of Object.entries(cost)) r[res] = (r[res] ?? 0) - v;
};

/** Why `pid` cannot build an embassy on `fieldId` in `hostId`'s realm now (null = possible). */
export function embassyBlocker(state: GameState, mode: ModeData, pid: PlayerId, hostId: PlayerId, fieldId: FieldId, checkCost = true): string | null {
  const def = mode.buildings[EMBASSY];
  const p = state.players[pid];
  if (!def || !p) return "UNKNOWN_BUILDING";
  if (!state.settings.advancedDiplomacy) return "ADVANCED_DIPLOMACY_OFF";
  if (pid === hostId) return "SELF";
  const host = state.players[hostId];
  if (!host || host.eliminated) return "UNKNOWN_PLAYER";
  if (def.requires && !p.research.done.includes(def.requires)) return "RESEARCH_REQUIRED";
  if (!negotiating(state.diplomacy, pid, hostId)) return "NO_NEGOTIATIONS";
  const field = state.fields[fieldId];
  if (!field) return "UNKNOWN_FIELD";
  if (field.ownerId !== hostId) return "NOT_THEIR_FIELD";
  if (!visibleFieldIds(state, mode, pid).has(fieldId)) return "NOT_VISIBLE";
  if (embassyIn(state.diplomacy.embassies, pid, hostId)) return "ALREADY";
  if (checkCost && !canPay(state, pid, def.cost)) return "NOT_ENOUGH_RESOURCES";
  if (armyPopulation(state, mode, pid) + embassyStaff(state, mode, pid) + num(def.upkeep.population) > (p.resources.population ?? 0)) return "NOT_ENOUGH_POPULATION";
  return null;
}

/** Why `pid` cannot build this extension in the embassy now (null = possible). */
export function embassyExtensionBlocker(state: GameState, mode: ModeData, pid: PlayerId, e: Embassy, extensionId: string, checkCost = true): string | null {
  const def = mode.buildings[EMBASSY];
  const ext = def?.extensions[extensionId];
  if (e.ownerId !== pid) return "NOT_YOURS";
  if (!state.settings.advancedDiplomacy) return "ADVANCED_DIPLOMACY_OFF";
  if (!embassyReady(e, state.round)) return "NOT_READY";
  if (!ext) return "UNKNOWN_EXTENSION";
  if (e.extensions.includes(extensionId)) return "ALREADY";
  if (ext.requires && !state.players[pid]!.research.done.includes(ext.requires)) return "RESEARCH_REQUIRED";
  if (checkCost && !canPay(state, pid, ext.cost)) return "NOT_ENOUGH_RESOURCES";
  return null;
}

export function applyEmbassyCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: EmbassyCommand, events: GameEvent[]): void {
  switch (cmd.type) {
    case "buildEmbassy": {
      const blocker = embassyBlocker(state, mode, actor, cmd.hostId, cmd.fieldId);
      if (blocker) throw new RuleError(blocker);
      const def = mode.buildings[EMBASSY]!;
      pay(state, actor, def.cost);
      const rounds = ownBuildRounds(state, mode, actor, buildRounds(mode, state.fields[cmd.fieldId]!.terrain, def.buildTime, knowsAbility(state, mode, actor, "diplomatic_ambition")));
      const e: Embassy = { id: newId(state, "e"), ownerId: actor, hostId: cmd.hostId, fieldId: cmd.fieldId, readyRound: state.round + rounds, extensions: [] };
      state.diplomacy.embassies.push(e);
      if (rounds === 0) events.push({ round: state.round, kind: "embassyBuilt", visibleTo: [actor, cmd.hostId], data: { ownerId: actor, hostId: cmd.hostId, fieldId: cmd.fieldId, playerId: actor, to: cmd.hostId } });
      break;
    }
    case "buildEmbassyExtension": {
      const e = state.diplomacy.embassies.find((x) => x.id === cmd.embassyId);
      if (!e) throw new RuleError("UNKNOWN_EMBASSY");
      const blocker = embassyExtensionBlocker(state, mode, actor, e, cmd.extensionId);
      if (blocker) throw new RuleError(blocker);
      pay(state, actor, mode.buildings[EMBASSY]!.extensions[cmd.extensionId]!.cost);
      e.extensions.push(cmd.extensionId);
      events.push({ round: state.round, kind: "embassyExtension", visibleTo: [actor], data: { extensionId: cmd.extensionId, hostId: e.hostId, playerId: actor, to: e.hostId } });
      break;
    }
    case "expelEmbassy": {
      const e = state.diplomacy.embassies.find((x) => x.id === cmd.embassyId);
      if (!e) throw new RuleError("UNKNOWN_EMBASSY");
      if (e.hostId !== actor) throw new RuleError("NOT_YOURS");
      state.diplomacy.embassies = state.diplomacy.embassies.filter((x) => x.id !== e.id);
      state.diplomacy.negotiations = state.diplomacy.negotiations.filter((n) => !pair(n.parties, e.ownerId, e.hostId));
      events.push({ round: state.round, kind: "embassyExpelled", visibleTo: [e.ownerId, e.hostId], data: { ownerId: e.ownerId, hostId: e.hostId, fieldId: e.fieldId, playerId: e.hostId, to: e.ownerId } });
      break;
    }
  }
}

/**
 * Round start: embassies that became ready are announced; an embassy whose field no longer belongs to its host
 * realm, or whose owner or host has fallen, is lost. Mutates `state`.
 */
export function runEmbassies(state: GameState, events: GameEvent[]): void {
  const kept: Embassy[] = [];
  for (const e of state.diplomacy.embassies) {
    const data = { ownerId: e.ownerId, hostId: e.hostId, fieldId: e.fieldId, playerId: e.ownerId, to: e.hostId };
    if (state.fields[e.fieldId]?.ownerId !== e.hostId || state.players[e.ownerId]?.eliminated || state.players[e.hostId]?.eliminated) {
      events.push({ round: state.round, kind: "embassyLost", visibleTo: [e.ownerId, e.hostId], data });
      continue;
    }
    if (e.readyRound === state.round) events.push({ round: state.round, kind: "embassyBuilt", visibleTo: [e.ownerId, e.hostId], data });
    kept.push(e);
  }
  state.diplomacy.embassies = kept;
}

/** Fields an embassy shows its owner: its own field, and with a spy network every field of the host realm. */
export function embassySight(state: GameState, mode: ModeData, pid: PlayerId): Set<FieldId> {
  const seen = new Set<FieldId>();
  const exts = mode.buildings[EMBASSY]?.extensions ?? {};
  for (const e of state.diplomacy?.embassies ?? []) {
    if (e.ownerId !== pid) continue;
    seen.add(e.fieldId);
    if (!embassyReady(e, state.round) || !e.extensions.some((x) => exts[x]?.effect.visionIntoRealm)) continue;
    for (const id of state.fieldOrder) if (state.fields[id]!.ownerId === e.hostId) seen.add(id);
  }
  return seen;
}
