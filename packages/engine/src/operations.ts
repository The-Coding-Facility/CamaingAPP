import type { ModeData, OperationDef } from "@warforge/modes";
import { economyOf } from "./economy.js";
import { RuleError } from "./errors.js";
import { newId } from "./army.js";
import { nextInt } from "./rng.js";
import type { FieldId, FieldState, GameEvent, GameState, PlayerId, PlayerState } from "./types.js";

type OperationResult = NonNullable<OperationDef["result"]>;

/** Finished, switched-on effects (building and extensions) on a field. */
export function fieldEffects(mode: ModeData, field: FieldState): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const inst of field.buildings) {
    if (inst.roundsLeft) continue;
    const def = mode.buildings[inst.typeId];
    if (!def) continue;
    const off = inst.off ?? [];
    if (!off.includes("self")) out.push(def.effect as Record<string, unknown>);
    for (const x of inst.extensions) if (!off.includes(x) && def.extensions[x]) out.push(def.extensions[x]!.effect as Record<string, unknown>);
  }
  return out;
}

/** A field counts as road with a built road or a finished building with `road: true` (Starfall: spaceport). */
export function hasRoad(state: Pick<GameState, "fields">, mode: ModeData, field: FieldState): boolean {
  return field.road || fieldEffects(mode, field).some((e) => e.road === true);
}

/** Morale (0.10.0): `morale` effects of own buildings plus the battle record; 0 in modes without morale. */
export function realmMorale(state: GameState, mode: ModeData, pid: PlayerId): number {
  if (!mode.rules.morale) return 0;
  let m = state.players[pid]?.moraleRecord ?? 0;
  for (const id of state.fieldOrder) {
    const f = state.fields[id]!;
    if (f.ownerId !== pid) continue;
    for (const e of fieldEffects(mode, f)) m += typeof e.morale === "number" ? e.morale : 0;
  }
  return m;
}

/** Changes the battle record within the mode's limits. Mutates. */
export function addMorale(mode: ModeData, p: PlayerState, delta: number): void {
  const cfg = mode.rules.morale;
  const v = (p.moraleRecord ?? 0) + delta;
  p.moraleRecord = cfg ? Math.max(cfg.min, Math.min(cfg.max, v)) : v;
}

/** Why `pid` cannot start the operation on the field now, or null. */
export function operationBlocker(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId, operationId: string): string | null {
  const def = mode.operations[operationId];
  const p = state.players[pid];
  const field = state.fields[fieldId];
  if (!def || !p) return "UNKNOWN_OPERATION";
  if (!field || field.ownerId !== pid) return "NOT_YOUR_FIELD";
  if (def.terrain && !def.terrain.includes(field.terrain)) return "WRONG_TERRAIN";
  if (def.requires && !p.research.done.includes(def.requires)) return "RESEARCH_REQUIRED";
  if (def.oncePerField && (field.opsDone ?? []).includes(operationId)) return "ALREADY_DONE";
  if ((state.operations ?? []).some((o) => o.fieldId === fieldId)) return "BUSY";
  for (const [res, v] of Object.entries(def.cost)) {
    if (res === "ap" ? p.ap < v : (p.resources[res] ?? 0) < v) return `NOT_ENOUGH_${res.toUpperCase()}`;
  }
  return null;
}

/** Command: pays the cost and starts the operation. */
export function startOperation(state: GameState, mode: ModeData, actor: PlayerId, fieldId: FieldId, operationId: string, events: GameEvent[]): void {
  const blocker = operationBlocker(state, mode, actor, fieldId, operationId);
  if (blocker) throw new RuleError(blocker);
  const def = mode.operations[operationId]!;
  const p = state.players[actor]!;
  for (const [res, v] of Object.entries(def.cost)) {
    if (res === "ap") p.ap -= v;
    else p.resources[res] = (p.resources[res] ?? 0) - v;
  }
  state.operations = [...(state.operations ?? []), { id: newId(state, "o"), playerId: actor, fieldId, operationId, roundsLeft: def.rounds }];
  events.push({ round: state.round, kind: "operationStarted", visibleTo: [actor], data: { fieldId, operationId, rounds: def.rounds } });
}

function applyResult(state: GameState, mode: ModeData, p: PlayerState, field: FieldState, r: OperationResult | undefined): void {
  if (!r) return;
  for (const [res, v] of Object.entries(r.resources ?? {})) p.resources[res] = (p.resources[res] ?? 0) + v;
  if (r.population) {
    const cap = economyOf(state, mode, p.id).population.cap;
    p.resources.population = Math.max(0, Math.min(Math.max(cap, p.resources.population ?? 0), (p.resources.population ?? 0) + r.population));
  }
  if (r.slots) field.extraSlots = (field.extraSlots ?? 0) + r.slots;
  if (r.morale) addMorale(mode, p, r.morale);
  if (r.cure) {
    delete field.infected;
    delete field.unrestUntil;
  }
  if (r.reveal) p.reveals = [...(p.reveals ?? []), { fieldId: field.id, range: r.reveal.range, untilRound: state.round + r.reveal.rounds }];
}

/** Round end: running operations advance; finished ones pay out (chance rolled with the game's dice). Mutates. */
export function runOperations(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const left = [];
  for (const op of state.operations ?? []) {
    const field = state.fields[op.fieldId];
    const p = state.players[op.playerId];
    const def = mode.operations[op.operationId];
    if (!field || !p || !def || field.ownerId !== op.playerId) {
      events.push({ round: state.round, kind: "operationLost", visibleTo: [op.playerId], data: { fieldId: op.fieldId, operationId: op.operationId } });
      continue;
    }
    op.roundsLeft -= 1;
    if (op.roundsLeft > 0) {
      left.push(op);
      continue;
    }
    applyResult(state, mode, p, field, def.result);
    let success: boolean | null = null;
    if (def.chance) {
      success = nextInt(state.rng, 1, 100) <= def.chance.pct;
      applyResult(state, mode, p, field, success ? def.chance.success : def.chance.failure);
    }
    if (def.oncePerField) field.opsDone = [...(field.opsDone ?? []), op.operationId];
    events.push({ round: state.round, kind: "operationDone", visibleTo: [op.playerId], data: { fieldId: op.fieldId, operationId: op.operationId, success } });
  }
  state.operations = left;
  for (const p of Object.values(state.players)) if (p.reveals) p.reveals = p.reveals.filter((r) => r.untilRound > state.round);
}
