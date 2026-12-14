import type { ModeData } from "@warforge/modes";
import { knowsAbility } from "./abilities.js";
import { partnersOf } from "./diplomacy.js";
import { embassySight } from "./embassies.js";
import { fieldsWithin } from "./topology.js";
import { fieldEffects } from "./operations.js";
import type { FieldId, FieldState, GameState, PlayerId } from "./types.js";

/** True if the field holds a finished building other than the settlement created by claiming. */
export function isBuilt(field: FieldState): boolean {
  return field.buildings.some((b) => b.typeId !== "settlement" && !b.roundsLeft);
}

/**
 * Fields a realm sees (spec §9.20): its own vision, its shared-vision partners' own vision (alliances,
 * blood pacts, teams) and the land of realms its spies watch.
 */
export function visibleFieldIds(state: GameState, mode: ModeData, playerId: PlayerId): Set<FieldId> {
  const all = Object.values(state.fields);
  if (!state.settings.fogOfWar) return new Set(all.map((f) => f.id));
  const seen = ownVision(state, mode, playerId);
  for (const partner of partnersOf(state, mode, playerId, "sharedVision")) for (const id of ownVision(state, mode, partner)) seen.add(id);
  // Spy Network: other realms' land close to the own land.
  if (knowsAbility(state, mode, playerId, "spy_network")) {
    const own = all.filter((f) => f.ownerId === playerId);
    const range = mode.rules.abilities.spyNetworkRange;
    for (const o of own) for (const id of fieldsWithin(state, o.id, range)) if (state.fields[id]!.ownerId && state.fields[id]!.ownerId !== playerId) seen.add(id);
  }
  // Embassies (0.7.0): their own field, and the whole host realm with a spy network.
  for (const id of embassySight(state, mode, playerId)) seen.add(id);
  // Spies see the watched realm's fields.
  const watched = new Set((state.players[playerId]?.spying ?? []).filter((x) => x.untilRound >= state.round).map((x) => x.playerId));
  if (watched.size > 0) for (const f of all) if (f.ownerId && watched.has(f.ownerId)) seen.add(f.id);
  return seen;
}

function ownVision(state: GameState, mode: ModeData, playerId: PlayerId): Set<FieldId> {
  const all = Object.values(state.fields);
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
    // 0.10.0: any finished building or extension with a vision range (Starfall: spy network, sensor array).
    for (const e of fieldEffects(mode, f)) if (typeof e.visionRange === "number") range = Math.max(range, e.visionRange);
    sources.push({ field: f, range });
  }
  // Operations that reveal land (Orbital survey).
  for (const r of state.players[playerId]?.reveals ?? []) if (r.untilRound >= state.round && state.fields[r.fieldId]) sources.push({ field: state.fields[r.fieldId]!, range: r.range });
  const seen = new Set<FieldId>();
  for (const s of sources) for (const id of fieldsWithin(state, s.field.id, s.range)) seen.add(id);
  return seen;
}

/** Adds currently visible fields to the player's explored list (mutates). */
export function updateExplored(state: GameState, mode: ModeData, playerId: PlayerId): void {
  const p = state.players[playerId]!;
  const known = new Set(p.explored);
  for (const id of visibleFieldIds(state, mode, playerId)) known.add(id);
  p.explored = state.fieldOrder.filter((id) => known.has(id));
}
