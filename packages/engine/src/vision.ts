import type { ModeData } from "@warforge/modes";
import { distance } from "./hex.js";
import type { FieldId, FieldState, GameState, PlayerId } from "./types.js";

/** True if the field holds a finished building other than the settlement created by claiming. */
export function isBuilt(field: FieldState): boolean {
  return field.buildings.some((b) => b.typeId !== "settlement" && !b.roundsLeft);
}

export function visibleFieldIds(state: GameState, mode: ModeData, playerId: PlayerId): Set<FieldId> {
  const all = Object.values(state.fields);
  if (!state.settings.fogOfWar) return new Set(all.map((f) => f.id));
  const v = mode.rules.vision;
  const sources: { field: FieldState; range: number }[] = [];
  for (const force of Object.values(state.forces)) {
    if (force.ownerId !== playerId) continue;
    sources.push({ field: state.fields[force.fieldId]!, range: force.soldiers.some((s) => s.kind === "character") ? v.army : v.unit });
  }
  for (const f of all) {
    if (f.ownerId !== playerId) continue;
    let range = isBuilt(f) ? v.built : v.claimed;
    if (f.buildings.some((b) => b.extensions.includes("watchtower"))) range = Math.max(range, v.watchtower);
    sources.push({ field: f, range });
  }
  const seen = new Set<FieldId>();
  for (const f of all) if (sources.some((s) => distance(s.field, f) <= s.range)) seen.add(f.id);
  // Spies see the watched realm's fields.
  const watched = new Set((state.players[playerId]?.spying ?? []).filter((x) => x.untilRound >= state.round).map((x) => x.playerId));
  if (watched.size > 0) for (const f of all) if (f.ownerId && watched.has(f.ownerId)) seen.add(f.id);
  return seen;
}

/** Adds currently visible fields to the player's explored list (mutates). */
export function updateExplored(state: GameState, mode: ModeData, playerId: PlayerId): void {
  const p = state.players[playerId]!;
  const known = new Set(p.explored);
  for (const id of visibleFieldIds(state, mode, playerId)) known.add(id);
  p.explored = state.fieldOrder.filter((id) => known.has(id));
}
