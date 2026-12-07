import { distance, moveCost, type FieldView, type ForceView, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";

const byId = (view: PlayerView) => new Map(view.fields.map((f) => [f.id, f]));

/** Where a force will stand after its planned moves. */
export function pathEnd(force: ForceView): string {
  return force.plannedPath?.at(-1) ?? force.fieldId;
}

/**
 * AP cost of the next planned step of `force` into `to`, using the engine's own rule (spec §9.5).
 * Works on the player's view: unknown road/owner count as "no road" / "not yours".
 */
export function nextStepCost(view: PlayerView, mode: ModeData, force: ForceView, to: string): number | null {
  const fields = byId(view);
  const fromId = pathEnd(force);
  const a = fields.get(fromId);
  const b = fields.get(to);
  if (!a || !b || distance(a, b) !== 1) return null;
  const terrain = mode.terrain[b.terrain];
  if (!terrain?.passable) return null;
  const asState = (f: FieldView) => ({ ...f, road: !!f.road, ownerId: f.ownerId === "unknown" ? null : f.ownerId });
  const state = { round: view.round, weather: { current: view.weather.current }, fields: { [a.id]: asState(a), [b.id]: asState(b) } } as unknown as GameState;
  const f = { ownerId: force.ownerId, movesThisRound: force.movesThisRound ?? 0 } as GameState["forces"][string];
  return moveCost(state, mode, f, a.id, b.id);
}
