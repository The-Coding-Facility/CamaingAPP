import type { ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import { applyEffect, infectField } from "./realm.js";
import { nextInt, pickWeighted } from "./rng.js";
import type { FieldId, GameEvent, GameState, PlayerId } from "./types.js";

/** True if the realm owns a building or extension of that id anywhere. */
function realmHas(state: GameState, pid: PlayerId, name: string): boolean {
  return state.fieldOrder.some((id) => {
    const f = state.fields[id]!;
    return f.ownerId === pid && f.buildings.some((b) => b.typeId === name || b.extensions.includes(name));
  });
}

/**
 * Random events (spec §9.23), only with the campaign's random-events setting: each realm has
 * `chancePct` plus `enemyTerritoryBonusPct` per own force standing in another realm's land. If only
 * that bonus made it happen, a bad event is chosen. Mutates `state`.
 */
export function rollRandomEvents(state: GameState, mode: ModeData, events: GameEvent[]): void {
  if (!state.settings.randomEvents) return;
  const cfg = mode.events.random;
  for (const p of Object.values(state.players)) {
    if (p.eliminated) continue;
    const abroad = Object.values(state.forces).filter((f) => {
      const owner = state.fields[f.fieldId]?.ownerId;
      return f.ownerId === p.id && owner && owner !== p.id;
    }).length;
    const roll = nextInt(state.rng, 1, 100);
    if (roll > cfg.chancePct + cfg.enemyTerritoryBonusPct * abroad) continue;
    const onlyBad = roll > cfg.chancePct;
    const options = Object.entries(cfg.events)
      .filter(([, e]) => (!e.requires || realmHas(state, p.id, e.requires)) && (!onlyBad || e.bad))
      .map(([id, e]) => ({ value: id, weight: e.weight }));
    if (options.length === 0) continue;
    const id = pickWeighted(state.rng, options);
    events.push({ round: state.round, kind: "randomEvent", visibleTo: [p.id], data: { eventId: id } });
    applyEffect(state, mode, p.id, id, cfg.events[id]!.effect, {}, events);
  }
}

/** Fields a catastrophe hits: the named ones, all of its terrain, or `effect.fields` random claimed fields. */
function catastropheFields(state: GameState, mode: ModeData, id: string, named: FieldId[] | undefined): FieldId[] {
  const effect = mode.events.catastrophes[id]!.effect;
  if (named && named.length > 0) {
    for (const f of named) if (!state.fields[f]) throw new RuleError("UNKNOWN_FIELD");
    return named;
  }
  if (effect.terrain) return state.fieldOrder.filter((f) => state.fields[f]!.terrain === effect.terrain);
  const pool = state.fieldOrder.filter((f) => state.fields[f]!.ownerId !== null);
  const picked: FieldId[] = [];
  for (let i = 0; i < (effect.fields ?? 1) && pool.length > 0; i++) picked.push(pool.splice(nextInt(state.rng, 0, pool.length - 1), 1)[0]!);
  return picked;
}

/** A catastrophe the host triggers (spec §9.23). Mutates `state`. */
export function triggerCatastrophe(state: GameState, mode: ModeData, id: string, named: FieldId[] | undefined, events: GameEvent[]): void {
  const def = mode.events.catastrophes[id];
  if (!def) throw new RuleError("UNKNOWN_CATASTROPHE");
  const fields = catastropheFields(state, mode, id, named);
  const rounds = def.effect.rounds ?? 1;
  for (const f of fields) {
    if (def.effect.action === "infect") infectField(state, f, []);
    if (def.effect.action === "blockField") state.fields[f]!.blockedUntil = Math.max(state.fields[f]!.blockedUntil ?? 0, state.round + rounds - 1);
  }
  events.push({ round: state.round, kind: "catastrophe", visibleTo: "all", data: { catastropheId: id } });
  const byOwner = new Map<PlayerId, FieldId[]>();
  for (const f of fields) {
    const owner = state.fields[f]!.ownerId;
    if (owner) byOwner.set(owner, [...(byOwner.get(owner) ?? []), f]);
  }
  for (const [owner, ids] of byOwner) events.push({ round: state.round, kind: "catastropheHit", visibleTo: [owner], data: { catastropheId: id, fieldIds: ids } });
}
