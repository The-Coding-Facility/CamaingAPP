import type { ModeData } from "@warforge/modes";
import type { BuildingInstance, GameState } from "./types.js";

/** Next unique building id. */
export function newBuildingId(state: GameState): string {
  state.seq += 1;
  return `b${state.seq}`;
}

/** World-market start prices of all tradable resources. */
export function startPrices(mode: ModeData): Record<string, number> {
  return Object.fromEntries(Object.entries(mode.resources).flatMap(([id, r]) => (r.market ? [[id, r.market.start]] : [])));
}

/**
 * Brings a saved state up to the current version (v0.1 saves lack the economy fields).
 * Returns the same object when nothing is missing; never mutates `input`.
 */
export function migrateState(input: GameState, mode: ModeData): GameState {
  if (input.version === 2) return input;
  const state = structuredClone(input) as GameState;
  state.version = 2;
  state.seq ??= 0;
  state.market ??= startPrices(mode);
  for (const id of state.fieldOrder) {
    const field = state.fields[id]!;
    field.buildings = field.buildings.map((b) => ({ ...b, id: (b as Partial<BuildingInstance>).id ?? newBuildingId(state), extensions: b.extensions ?? [] }));
  }
  for (const p of Object.values(state.players)) {
    p.research ??= { done: [], pending: [] };
    p.growthTimer ??= 0;
    p.starvingRounds ??= 0;
    for (const [res, def] of Object.entries(mode.resources)) p.resources[res] ??= def.start;
  }
  return state;
}
