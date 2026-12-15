import type { ModeData, Mods, RealmEffectDef } from "@warforge/modes";
import { newId } from "./army.js";
import { capitalOf } from "./economy.js";
import { RuleError } from "./errors.js";
import { adjacentIds, areAdjacent, fieldDistance } from "./topology.js";
import { offerMerchant } from "./merchant.js";
import { nextInt } from "./rng.js";
import type { FieldId, FieldState, GameEvent, GameState, PlayerId } from "./types.js";
import { armyAt } from "./neutrals.js";

export const NO_MODS: Mods = { productionPct: 0, goldIncomePct: 0, marketPct: 0, tacticalHome: 0, roadCostPct: 0, quarantine: 0, extraMove: 0, noMove: 0, townProductionPct: 0, noGrowth: 0 };

/** Sum of a realm's active modifiers: temporary effects plus active decrees. */
export function realmMods(state: GameState, mode: ModeData, pid: PlayerId): Mods {
  const m = { ...NO_MODS };
  const p = state.players?.[pid];
  if (!p) return m;
  const add = (mods: Partial<Mods>) => {
    for (const [k, v] of Object.entries(mods)) m[k as keyof Mods] += v ?? 0;
  };
  for (const e of p.effects ?? []) if (e.fromRound <= state.round && state.round <= e.untilRound) add(e.mods);
  for (const d of p.edicts?.decrees ?? []) add(mode.edicts.decrees[d]?.mods ?? {});
  return m;
}

/** Output of a field's buildings in %: blocked or rebelling 0, infected reduced, infected under quarantine 0. */
export function fieldOutputPct(state: GameState, mode: ModeData, field: FieldState): number {
  if ((field.blockedUntil ?? 0) >= state.round || (field.unrestUntil ?? 0) >= state.round) return 0;
  // 0.12.0: a neutral army standing on the field stops its income until it is driven out.
  if (armyAt(state, field.id)) return 0;
  if (!field.infected) return 100;
  if (field.ownerId && realmMods(state, mode, field.ownerId).quarantine > 0) return 0;
  return 100 - mode.edicts.disease.productionPenaltyPct;
}

const chance = (state: GameState, pct: number) => pct > 0 && nextInt(state.rng, 1, 100) <= pct;

function neighbourIds(state: GameState, field: FieldState): FieldId[] {
  return adjacentIds(state, field.id);
}

export function isPlagueImmune(state: GameState, mode: ModeData, pid: PlayerId): boolean {
  const faction = mode.factions[state.players[pid]?.factionId ?? ""];
  return faction?.traits.some((t) => t.id === "plague_immune") ?? false;
}

/** Infects a field and logs it for its owner (and `also`). */
export function infectField(state: GameState, fieldId: FieldId, events: GameEvent[], also: PlayerId[] = []): void {
  const field = state.fields[fieldId];
  if (!field || field.infected) return;
  field.infected = true;
  const to = [...new Set([...(field.ownerId ? [field.ownerId] : []), ...also])];
  if (to.length > 0) events.push({ round: state.round, kind: "fieldInfected", visibleTo: to, data: { fieldId } });
}

/**
 * One round of disease (spec §9.16): infected armies infect their field, infected fields infect one
 * neighbour, armies on infected fields fall ill (plague-immune factions excepted). Quarantine stops
 * spreading from the quarantining realm. Mutates `state`.
 */
export function spreadDisease(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const pct = mode.edicts.disease.spreadChancePct;
  const quarantined = (pid: PlayerId | null) => pid !== null && realmMods(state, mode, pid).quarantine > 0;
  for (const force of Object.values(state.forces)) {
    const field = state.fields[force.fieldId]!;
    if (force.infected && !field.infected && !quarantined(force.ownerId) && chance(state, pct)) infectField(state, field.id, events);
  }
  const sick = state.fieldOrder.filter((id) => state.fields[id]!.infected);
  for (const id of sick) {
    const field = state.fields[id]!;
    if (quarantined(field.ownerId) || !chance(state, pct)) continue;
    const options = neighbourIds(state, field).filter((n) => !state.fields[n]!.infected && mode.terrain[state.fields[n]!.terrain]?.passable);
    if (options.length > 0) infectField(state, options[nextInt(state.rng, 0, options.length - 1)]!, events);
  }
  for (const force of Object.values(state.forces)) {
    if (state.fields[force.fieldId]!.infected && !force.infected && !isPlagueImmune(state, mode, force.ownerId)) force.infected = true;
  }
}

export interface EffectTarget {
  fieldId?: FieldId;
  targetPlayerId?: PlayerId;
  soldierId?: string;
}

const ownedFields = (state: GameState, pid: PlayerId) => state.fieldOrder.filter((id) => state.fields[id]!.ownerId === pid);

/** Throws BAD_TARGET (or NOTHING_TO_REVIVE) unless the effect's target is given and valid. */
export function checkTarget(state: GameState, mode: ModeData, pid: PlayerId, effect: RealmEffectDef, t: EffectTarget): void {
  const bad = () => new RuleError("BAD_TARGET", "Pick a valid target");
  const field = t.fieldId ? state.fields[t.fieldId] : undefined;
  switch (effect.target ?? "none") {
    case "ownField":
      if (!field || field.ownerId !== pid) throw bad();
      break;
    case "infectedOwnField":
      if (!field || field.ownerId !== pid || !field.infected) throw bad();
      break;
    case "neighborField": {
      if (!field || field.ownerId === pid || !mode.terrain[field.terrain]?.passable) throw bad();
      if (!ownedFields(state, pid).some((id) => areAdjacent(state, id, field.id))) throw bad();
      break;
    }
    case "realm": {
      const other = t.targetPlayerId ? state.players[t.targetPlayerId] : undefined;
      if (!other || other.id === pid || other.eliminated) throw bad();
      break;
    }
    case "lostSoldier": {
      const fallen = state.players[pid]!.fallen ?? [];
      if (fallen.length === 0) throw new RuleError("NOTHING_TO_REVIVE");
      if (t.soldierId && !fallen.some((s) => s.id === t.soldierId)) throw bad();
      break;
    }
  }
  if ((effect.action === "spawnUnit" || effect.action === "revive") && !capitalOf(state, pid)) throw new RuleError("NO_CAPITAL");
}

/** The realm's field farthest from its capital (unrest). */
function farthestField(state: GameState, pid: PlayerId): FieldId | undefined {
  const cap = capitalOf(state, pid);
  const own = ownedFields(state, pid).filter((id) => id !== cap?.fieldId);
  if (!cap || own.length === 0) return undefined;
  const far = (id: FieldId) => {
    const d = fieldDistance(state, id, cap.fieldId);
    return d === Infinity ? -1 : d;
  };
  return own.reduce((best, id) => (far(id) > far(best) ? id : best));
}

/**
 * Applies an edict, ritual or event effect for realm `pid` (spec §9.16, §9.23). The target must
 * have been checked. Mutates `state`.
 */
export function applyEffect(state: GameState, mode: ModeData, pid: PlayerId, source: string, effect: RealmEffectDef, t: EffectTarget, events: GameEvent[], discoveryChancePct = 0): void {
  const p = state.players[pid]!;
  for (const [res, v] of Object.entries(effect.gain ?? {})) p.resources[res] = Math.max(0, (p.resources[res] ?? 0) + v);
  const rounds = effect.rounds ?? 1;
  if (effect.mods) p.effects.push({ source, mods: effect.mods, fromRound: state.round, untilRound: state.round + rounds - 1 });
  if (effect.then) p.effects.push({ source, mods: effect.then.mods, fromRound: state.round + rounds, untilRound: state.round + rounds + effect.then.rounds - 1 });
  if (!effect.action || (effect.chancePct !== undefined && !chance(state, effect.chancePct))) return;
  const capital = () => capitalOf(state, pid)!.fieldId;
  switch (effect.action) {
    case "cure": {
      const field = state.fields[t.fieldId!]!;
      field.infected = false;
      for (const f of Object.values(state.forces)) if (f.fieldId === field.id) f.infected = false;
      break;
    }
    case "infect": {
      const own = ownedFields(state, pid);
      const id = t.fieldId ?? (own.length > 0 ? own[nextInt(state.rng, 0, own.length - 1)] : undefined);
      if (id) infectField(state, id, events, [pid]);
      break;
    }
    case "spawnUnit": {
      const u = effect.unit!;
      const id = newId(state, "f");
      const soldier = { id: newId(state, "s"), kind: "unit" as const, name: u.name, typeId: u.typeId, models: u.models, points: u.points, equipment: [], skills: [], wounds: [] };
      state.forces[id] = { id, ownerId: pid, name: u.name, fieldId: capital(), soldiers: [soldier], plannedPath: [], movesThisRound: 0, supply: {} };
      break;
    }
    case "revive": {
      const idx = t.soldierId ? p.fallen.findIndex((s) => s.id === t.soldierId) : p.fallen.length - 1;
      const [soldier] = p.fallen.splice(idx, 1);
      const id = newId(state, "f");
      state.forces[id] = { id, ownerId: pid, name: soldier!.name, fieldId: capital(), soldiers: [{ ...soldier!, wounds: [], unavailableRounds: 0 }], plannedPath: [], movesThisRound: 0, supply: {} };
      break;
    }
    case "spy": {
      const target = t.targetPlayerId!;
      p.spying = [...p.spying.filter((x) => x.playerId !== target), { playerId: target, untilRound: state.round + rounds - 1 }];
      if (chance(state, discoveryChancePct)) events.push({ round: state.round, kind: "spiesDiscovered", visibleTo: [target, pid], data: { playerId: pid, targetId: target } });
      break;
    }
    case "merchant":
      if (mode.merchants.enabled) offerMerchant(state, mode, pid, events, "A");
      break;
    case "blockField": {
      const ids = t.fieldId ? [t.fieldId] : ownedFields(state, pid).filter((id) => !effect.building || state.fields[id]!.buildings.some((b) => b.typeId === effect.building || b.extensions.includes(effect.building!)));
      for (const id of effect.building ? ids.slice(0, 1) : ids) state.fields[id]!.blockedUntil = Math.max(state.fields[id]!.blockedUntil ?? 0, state.round + rounds - 1);
      break;
    }
    case "unrest": {
      const id = t.fieldId ?? farthestField(state, pid);
      if (id) state.fields[id]!.unrestUntil = state.round + rounds - 1;
      break;
    }
  }
}

/** Removes effects and spying that ended before the current round. */
export function expireRealmEffects(state: GameState): void {
  for (const p of Object.values(state.players)) {
    p.effects = p.effects.filter((e) => e.untilRound >= state.round);
    p.spying = p.spying.filter((x) => x.untilRound >= state.round);
  }
  state.bans = state.bans.filter((b) => b.untilRound >= state.round);
}
