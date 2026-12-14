import type { ModeData } from "@warforge/modes";
import { newId, soldierPopulation } from "./army.js";
import { hostile } from "./diplomacy.js";
import { RuleError } from "./errors.js";
import { fieldEffects } from "./operations.js";
import type { FieldId, ForceState, GameEvent, GameState, PlayerId } from "./types.js";

/**
 * Food ships (0.10.0, modes with `units.foodShips`): armies are fed by the realm on own, allied and unclaimed
 * fields; in hostile land they eat the cargo of the ships they carry and shrink without it.
 */

/** True when the realm feeds a force of `pid` standing on the field. */
export function isSupplied(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId): boolean {
  const owner = state.fields[fieldId]?.ownerId ?? null;
  return owner === null || owner === pid || !hostile(state, mode, pid, owner);
}

/** Food a force eats per round in hostile land: its population cost × food per population. */
export function forceFoodNeed(mode: ModeData, force: ForceState): number {
  const pop = force.soldiers.reduce((s, x) => s + soldierPopulation(mode, x), 0);
  return Math.ceil(pop * mode.rules.economy.foodPerPopulation);
}

/** Food one ship carries for the realm: base capacity plus `cargoBonus` of its finished buildings. */
export function shipCapacity(state: GameState, mode: ModeData, pid: PlayerId): number {
  const base = mode.units.foodShips?.capacity ?? 0;
  let bonus = 0;
  for (const id of state.fieldOrder) {
    const f = state.fields[id]!;
    if (f.ownerId === pid) for (const e of fieldEffects(mode, f)) bonus += typeof e.cargoBonus === "number" ? e.cargoBonus : 0;
  }
  return base + bonus;
}

/** Cost of `count` ships built on the field (`shipCostPct` of its buildings applies). */
export function shipCost(state: GameState, mode: ModeData, fieldId: FieldId, count: number): Record<string, number> {
  const f = state.fields[fieldId];
  const pct = f ? fieldEffects(mode, f).reduce((s, e) => s + (typeof e.shipCostPct === "number" ? e.shipCostPct : 0), 0) : 0;
  return Object.fromEntries(Object.entries(mode.units.foodShips?.cost ?? {}).map(([res, v]) => [res, Math.ceil(v * count * Math.max(0, 1 + pct / 100))]));
}

/** Why `pid` cannot order ships on the field, or null. */
export function buildShipsBlocker(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId, count: number): string | null {
  if (!mode.units.foodShips) return "NO_FOOD_SHIPS";
  const f = state.fields[fieldId];
  if (!f || f.ownerId !== pid) return "NOT_YOUR_FIELD";
  if (!fieldEffects(mode, f).some((e) => e.shipyard === true)) return "NO_SHIPYARD";
  if (!Number.isInteger(count) || count < 1 || count > 20) return "BAD_COUNT";
  const p = state.players[pid]!;
  for (const [res, v] of Object.entries(shipCost(state, mode, fieldId, count))) if ((p.resources[res] ?? 0) < v) return `NOT_ENOUGH_${res.toUpperCase()}`;
  return null;
}

/** Command: pays for ships that are launched at the end of the round. */
export function buildShips(state: GameState, mode: ModeData, actor: PlayerId, fieldId: FieldId, count: number, events: GameEvent[]): void {
  const blocker = buildShipsBlocker(state, mode, actor, fieldId, count);
  if (blocker) throw new RuleError(blocker);
  const p = state.players[actor]!;
  for (const [res, v] of Object.entries(shipCost(state, mode, fieldId, count))) p.resources[res] = (p.resources[res] ?? 0) - v;
  state.shipOrders = [...(state.shipOrders ?? []), { id: newId(state, "so"), playerId: actor, fieldId, count }];
  events.push({ round: state.round, kind: "shipsOrdered", visibleTo: [actor], data: { fieldId, count } });
}

/** Command: moves ships with their share of the cargo to another own force on the same field (none = a new convoy). */
export function transferShips(state: GameState, mode: ModeData, actor: PlayerId, fromId: string, toId: string | undefined, count: number, events: GameEvent[]): void {
  const from = state.forces[fromId];
  if (!from || from.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
  const have = from.ships ?? 0;
  if (!Number.isInteger(count) || count < 1 || count > have) throw new RuleError("BAD_COUNT");
  let to = toId ? state.forces[toId] : undefined;
  if (toId && (!to || to.ownerId !== actor || to.kind === "wagon")) throw new RuleError("NOT_YOUR_FORCE");
  if (to && to.fieldId !== from.fieldId) throw new RuleError("NOT_SAME_FIELD");
  if (to?.id === from.id) throw new RuleError("BAD_COUNT");
  const cargo = Math.floor(((from.cargo ?? 0) * count) / have);
  if (!to) {
    const id = newId(state, "f");
    to = state.forces[id] = { id, ownerId: actor, kind: "convoy", name: convoyName(mode), fieldId: from.fieldId, soldiers: [], plannedPath: [], movesThisRound: 0, supply: {} };
  }
  to.ships = (to.ships ?? 0) + count;
  to.cargo = (to.cargo ?? 0) + cargo;
  from.ships = have - count;
  from.cargo = (from.cargo ?? 0) - cargo;
  if (from.ships === 0) {
    delete from.ships;
    delete from.cargo;
  }
  dropIfEmpty(state, from);
  events.push({ round: state.round, kind: "shipsTransferred", visibleTo: [actor], data: { from: fromId, to: to.id, count } });
}

const convoyName = (mode: ModeData) => (mode.labels.convoy ? mode.labels.convoy.en : "Food ships");

/** A force without soldiers stays as a convoy while it has ships (wagons always stay); otherwise it is gone. Mutates. */
export function dropIfEmpty(state: GameState, force: ForceState): void {
  if (force.soldiers.length > 0 || force.kind === "wagon") return;
  if ((force.ships ?? 0) > 0) force.kind = "convoy";
  else delete state.forces[force.id];
}

/** Round end: launch ordered ships, lose lone convoys to hostile soldiers, feed armies in hostile land, refill ships. */
export function runSupplyShips(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const cfg = mode.units.foodShips;
  if (!cfg) return;
  for (const o of state.shipOrders ?? []) {
    let convoy = Object.values(state.forces).find((f) => f.ownerId === o.playerId && f.kind === "convoy" && f.fieldId === o.fieldId);
    if (!convoy) {
      const id = newId(state, "f");
      convoy = state.forces[id] = { id, ownerId: o.playerId, kind: "convoy", name: convoyName(mode), fieldId: o.fieldId, soldiers: [], plannedPath: [], movesThisRound: 0, supply: {} };
    }
    convoy.ships = (convoy.ships ?? 0) + o.count;
    convoy.cargo ??= 0;
    events.push({ round: state.round, kind: "shipsBuilt", visibleTo: [o.playerId], data: { forceId: convoy.id, fieldId: o.fieldId, count: o.count } });
  }
  state.shipOrders = [];

  for (const c of Object.values(state.forces).filter((f) => f.kind === "convoy")) {
    const foes = Object.values(state.forces).filter((f) => f.fieldId === c.fieldId && f.soldiers.length > 0 && f.ownerId !== c.ownerId && hostile(state, mode, c.ownerId, f.ownerId));
    if (foes.length === 0) continue;
    delete state.forces[c.id];
    const by = [...new Set(foes.map((f) => f.ownerId))];
    events.push({ round: state.round, kind: "convoyIntercepted", visibleTo: [c.ownerId, ...by], data: { forceId: c.id, fieldId: c.fieldId, owner: c.ownerId, by } });
  }

  for (const f of Object.values(state.forces)) {
    if (f.soldiers.length === 0 || isSupplied(state, mode, f.ownerId, f.fieldId)) continue;
    const need = forceFoodNeed(mode, f);
    if ((f.cargo ?? 0) >= need) {
      if (f.ships) f.cargo = (f.cargo ?? 0) - need;
      continue;
    }
    if (f.ships) f.cargo = 0;
    for (const s of f.soldiers) {
      if (s.kind !== "unit") continue;
      const lost = Math.max(1, Math.ceil((s.models * cfg.shrinkPct) / 100));
      const models = Math.max(0, s.models - lost);
      s.points = s.models > 0 ? Math.round((s.points * models) / s.models) : 0;
      s.models = models;
    }
    f.soldiers = f.soldiers.filter((s) => s.kind !== "unit" || s.models > 0);
    events.push({ round: state.round, kind: "armyStarving", visibleTo: [f.ownerId], data: { forceId: f.id, fieldId: f.fieldId } });
    dropIfEmpty(state, f);
  }

  for (const f of Object.values(state.forces)) {
    if (!f.ships || !isSupplied(state, mode, f.ownerId, f.fieldId)) continue;
    const p = state.players[f.ownerId];
    if (!p) continue;
    const want = f.ships * shipCapacity(state, mode, f.ownerId) - (f.cargo ?? 0);
    const take = Math.max(0, Math.min(want, p.resources.food ?? 0));
    f.cargo = (f.cargo ?? 0) + take;
    p.resources.food = (p.resources.food ?? 0) - take;
  }
}
