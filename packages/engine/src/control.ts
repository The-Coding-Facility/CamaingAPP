import type { ModeData } from "@warforge/modes";
import { neighbors } from "./hex.js";
import type { FieldId, FieldState, GameState, PlayerId } from "./types.js";

/** Field ids by "q,r", built once per fields object (coordinates never change). */
const indexes = new WeakMap<object, Map<string, FieldId>>();
function byCoord(state: GameState): Map<string, FieldId> {
  let m = indexes.get(state.fields);
  if (!m) {
    m = new Map(Object.values(state.fields).map((f) => [`${f.q},${f.r}`, f.id]));
    indexes.set(state.fields, m);
  }
  return m;
}

/** True if the field touches land of `pid`. */
export function bordersLandOf(state: GameState, field: FieldState, pid: PlayerId): boolean {
  const idx = byCoord(state);
  return neighbors(field).some((n) => {
    const id = idx.get(`${n.q},${n.r}`);
    return id !== undefined && state.fields[id]!.ownerId === pid;
  });
}

/**
 * Control `pid` gains per round on an unclaimed field (0.8.0): `borderPerRound` when the field is claimable and
 * borders the realm's land, plus `perRound` when one of its forces stands there. 0 on claimed fields.
 */
export function controlGain(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId): number {
  const f = state.fields[fieldId];
  if (!f || f.ownerId !== null) return 0;
  const c = mode.rules.control;
  let gain = 0;
  if (mode.terrain[f.terrain]?.claimable && bordersLandOf(state, f, pid)) gain += c.borderPerRound;
  if (Object.values(state.forces).some((x) => x.ownerId === pid && x.fieldId === fieldId)) gain += c.perRound;
  return gain;
}

/** Round end: every realm gains its control on every unclaimed field (capped at 100). Mutates `state`. */
export function gainControl(state: GameState, mode: ModeData): void {
  const realms = Object.values(state.players).filter((p) => !p.eliminated).map((p) => p.id);
  for (const id of state.fieldOrder) {
    const f = state.fields[id]!;
    if (f.ownerId !== null) continue;
    for (const pid of realms) {
      const gain = controlGain(state, mode, pid, id);
      if (gain > 0) f.controlBy[pid] = Math.min(100, (f.controlBy[pid] ?? 0) + gain);
    }
  }
}
