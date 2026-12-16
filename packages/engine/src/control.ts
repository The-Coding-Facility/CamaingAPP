import type { ModeData } from "@warforge/modes";
import { adjacentIds } from "./topology.js";
import type { FieldId, FieldState, GameState, PlayerId } from "./types.js";
import { neutralHolds } from "./neutrals.js";
import { traitEffect } from "./army.js";

/** True if the field touches land of `pid`. */
export function bordersLandOf(state: GameState, field: FieldState, pid: PlayerId): boolean {
  return adjacentIds(state, field.id).some((id) => state.fields[id]!.ownerId === pid);
}

/**
 * Control `pid` gains per round on an unclaimed field (0.8.0): `borderPerRound` when the field is claimable and
 * borders the realm's land, plus `perRound` when one of its forces stands there. 0 on claimed fields.
 */
export function controlGain(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId): number {
  const f = state.fields[fieldId];
  if (!f || f.ownerId !== null) return 0;
  // 0.12.0: no control builds up where a neutral base or army stands.
  if (neutralHolds(state, fieldId)) return 0;
  const c = mode.rules.control;
  let gain = 0;
  if (mode.terrain[f.terrain]?.claimable && bordersLandOf(state, f, pid)) gain += c.borderPerRound;
  if (Object.values(state.forces).some((x) => x.ownerId === pid && x.fieldId === fieldId)) gain += c.perRound;
  // 0.13.0: faction abilities and research can make control build up faster.
  const pct = traitEffect(state, mode, pid, "controlGainPct");
  return pct && gain > 0 ? Math.max(0, Math.round(gain * (1 + pct / 100))) : gain;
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
