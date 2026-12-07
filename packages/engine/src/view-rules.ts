import type { ModeData } from "@warforge/modes";
import { buildBlocker, extendBlocker, researchState, slotsOf } from "./economy-commands.js";
import type { PlayerView } from "./project.js";
import type { BuildingInstance, FieldId, GameState } from "./types.js";

const HOST = "\u0000host";

/**
 * The part of the game state a player can see of themselves, shaped so the engine's own rule checks run on it.
 * Own fields carry full buildings; the checks only read the actor's fields and player data.
 */
function stateOfView(view: PlayerView): { state: GameState; actor: string } {
  const actor = view.me?.id ?? HOST;
  const fields: GameState["fields"] = {};
  for (const f of view.fields) {
    fields[f.id] = {
      id: f.id,
      q: f.q,
      r: f.r,
      terrain: f.terrain,
      ownerId: f.ownerId === "unknown" ? null : f.ownerId,
      road: f.road ?? false,
      camp: f.camp ?? false,
      buildings: f.ownerId === actor ? ((f.buildings ?? []) as BuildingInstance[]) : [],
    } as GameState["fields"][string];
  }
  const players = view.me ? { [actor]: view.me } : {};
  return { state: { fields, fieldOrder: view.fields.map((f) => f.id), players } as unknown as GameState, actor };
}

/** Why the viewer cannot build `buildingId` on the field (null = possible). */
export function viewBuildBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, buildingId: string, checkCost = true): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return buildBlocker(state, mode, actor, fieldId, buildingId, checkCost);
}

/** Why the viewer cannot add the extension (null = possible). */
export function viewExtendBlocker(view: PlayerView, mode: ModeData, fieldId: FieldId, instanceId: string, extensionId: string, checkCost = true): string | null {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "NOT_YOUR_FIELD";
  return extendBlocker(state, mode, actor, fieldId, instanceId, extensionId, checkCost);
}

/** Where a research node stands for the viewer. */
export function viewResearchState(view: PlayerView, mode: ModeData, nodeId: string): ReturnType<typeof researchState> {
  const { state, actor } = stateOfView(view);
  if (!view.me) return "TIER_LOCKED";
  return researchState(state, mode, actor, nodeId);
}

/** Building slots of one of the viewer's fields. */
export function viewSlots(view: PlayerView, mode: ModeData, fieldId: FieldId): { total: number; used: number } {
  return slotsOf(stateOfView(view).state, mode, fieldId);
}
