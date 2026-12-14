import type { ModeData } from "@warforge/modes";
import { hasRoad } from "./operations.js";
import { realmMods } from "./realm.js";
import { seasonOf } from "./season.js";
import type { FieldId, ForceState, GameState } from "./types.js";

/**
 * AP cost of moving `force` from `from` to the neighbouring `to` as its next move this round
 * (spec §9.5): base by move number, roads, season, weather, slow terrain.
 * `moveIndex` overrides the move number (1-based); default is movesThisRound + 1.
 */
export function moveCost(state: GameState, mode: ModeData, force: ForceState, from: FieldId, to: FieldId, moveIndex?: number): number {
  const rules = mode.rules.move;
  // Forced March: the next planned step is free.
  if (moveIndex === undefined && (force.freeMoves ?? 0) > 0) return 0;
  const n = moveIndex ?? force.movesThisRound + 1;
  // Rally and similar effects: the first `extraMove` moves of each force cost nothing.
  if (n <= realmMods(state, mode, force.ownerId).extraMove) return 0;
  const a = state.fields[from]!;
  const b = state.fields[to]!;
  let cost = n > 1 && hasRoad(state, mode, a) && hasRoad(state, mode, b) ? rules.roadFollowUpCost : n;
  const season = seasonOf(state.round, mode).id;
  if (season === "winter" && n === 1) cost = rules.winterFirstMoveCost;
  if (season === "summer" && n >= 2) cost *= rules.summerMultiplierFromMove;
  cost *= mode.weather[state.weather.current]?.moveMultiplier ?? 1;
  const terrain = mode.terrain[b.terrain];
  if (terrain?.slowIfNotOwned && b.ownerId !== force.ownerId) cost += rules.slowTerrainSurcharge;
  return cost;
}
