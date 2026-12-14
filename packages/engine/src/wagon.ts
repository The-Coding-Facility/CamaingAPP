import { tx, type ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import { newBuildingId } from "./migrate.js";
import { fieldDistance } from "./topology.js";
import type { FieldId, ForceState, GameEvent, GameState, PlayerId } from "./types.js";

/** Forces that fight: armies. Wagons (0.10.0) and convoys never start or join a battle. */
export function isCombatForce(f: ForceState): boolean {
  return (f.kind ?? "army") === "army";
}

/** The level a new capital starts at: the first level in buildings.yaml. */
export function capitalStartLevel(mode: ModeData): string {
  return Object.keys(mode.buildings.capital?.levels ?? {})[0] ?? "fortified_city";
}

/** The shown name of the wagon (labels.yaml → wagon). */
export function wagonName(mode: ModeData): string {
  return mode.labels.wagon ? tx(mode.labels.wagon, "en") : "Wagon";
}

/** Why `pid` cannot found its capital on the field, or null. */
export function foundBlocker(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId): string | null {
  const f = state.fields[fieldId];
  const t = f ? mode.terrain[f.terrain] : undefined;
  if (!f || !t?.passable || !t.claimable || f.ownerId !== null || f.camp) return "CANNOT_FOUND";
  if (Object.values(state.forces).some((x) => x.fieldId === fieldId && x.ownerId !== pid)) return "CANNOT_FOUND";
  return null;
}

/** Builds the capital (first level) on the field, claims it, pays the founding prestige, removes the wagon. Mutates. */
function found(state: GameState, mode: ModeData, wagon: ForceState, fieldId: FieldId, auto: boolean, events: GameEvent[]): void {
  const pid = wagon.ownerId;
  const field = state.fields[fieldId]!;
  field.ownerId = pid;
  field.controlBy[pid] = 100;
  field.buildings.push({ id: newBuildingId(state), typeId: "capital", level: capitalStartLevel(mode), extensions: [] });
  const p = state.players[pid]!;
  p.resources.prestige = (p.resources.prestige ?? 0) + (mode.rules.start.wagon?.foundPrestige ?? 0);
  delete state.forces[wagon.id];
  events.push({ round: state.round, kind: "capitalFounded", visibleTo: [pid], data: { fieldId, auto } });
}

/** Command: found the capital where the wagon stands. */
export function foundCapital(state: GameState, mode: ModeData, actor: PlayerId, forceId: string, events: GameEvent[]): void {
  const w = state.forces[forceId];
  if (!w || w.kind !== "wagon") throw new RuleError("UNKNOWN_FORCE");
  if (w.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
  if (w.plannedPath.length > 0) throw new RuleError("MOVING", "Cancel the wagon's move first");
  const blocker = foundBlocker(state, mode, actor, w.fieldId);
  if (blocker) throw new RuleError(blocker, "No capital can stand here");
  found(state, mode, w, w.fieldId, false, events);
}

/** Round end of the last wagon round: every wagon founds where it stands, else on the nearest allowed field. */
export function settleWagons(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const cfg = mode.rules.start.wagon;
  if (!cfg || state.round < cfg.settleRounds) return;
  for (const w of Object.values(state.forces).filter((f) => f.kind === "wagon")) {
    const pid = w.ownerId;
    const choices = state.fieldOrder
      .filter((id) => !foundBlocker(state, mode, pid, id))
      .map((id) => ({ id, d: fieldDistance(state, w.fieldId, id) }))
      .filter((c) => c.d < Infinity)
      .sort((a, b) => a.d - b.d);
    if (choices[0]) found(state, mode, w, choices[0].id, true, events);
  }
}
