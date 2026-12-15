import { areAdjacent, moveCost, type FieldView, type ForceView, type GameState, type PlayerView, type TopologyState } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { isRoutesMap } from "./field-label.js";

const byId = (view: PlayerView) => new Map(view.fields.map((f) => [f.id, f]));

/** Where a force will stand after its planned moves. */
export function pathEnd(force: ForceView): string {
  return force.plannedPath?.at(-1) ?? force.fieldId;
}

/** The view as the engine's map topology: hex neighbours, or the known routes on routes maps (0.10.0). */
export function viewTopology(view: PlayerView, mode: ModeData): TopologyState {
  const fields = Object.fromEntries(view.fields.map((f) => [f.id, f])) as unknown as GameState["fields"];
  return isRoutesMap(mode) ? { fields, routes: view.routes } : { fields };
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
  if (!a || !b || !areAdjacent(viewTopology(view, mode), a.id, b.id)) return null;
  const terrain = mode.terrain[b.terrain];
  if (!terrain?.passable) return null;
  const asState = (f: FieldView) => ({ ...f, road: !!f.road, ownerId: f.ownerId === "unknown" ? null : f.ownerId });
  // The viewer's realm effects (Rally …) as one effect for this round, so free moves show as 0 AP (0.10.0).
  const players = view.me && view.me.id === force.ownerId ? { [force.ownerId]: { effects: [{ source: "view", mods: view.me.mods, fromRound: view.round, untilRound: view.round }], edicts: { decrees: [] } } } : {};
  const state = { round: view.round, weather: { current: view.weather.current }, players, fields: { [a.id]: asState(a), [b.id]: asState(b) } } as unknown as GameState;
  const f = { ownerId: force.ownerId, movesThisRound: force.movesThisRound ?? 0, freeMoves: force.freeMoves ?? 0 } as GameState["forces"][string];
  return moveCost(state, mode, f, a.id, b.id);
}
