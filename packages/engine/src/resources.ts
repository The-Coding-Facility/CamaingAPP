import type { ModeData } from "@warforge/modes";
import type { GameState } from "./types.js";

/**
 * 0.11.0: a mode lists the resources it has. Food, population, prestige and research points are optional; a mode
 * without one never produces, consumes, shows or stores it (Burning Worlds has Credits only).
 */
export function hasResource(mode: ModeData, id: string): boolean {
  return id in mode.resources;
}

/** The resource research is paid with (research points unless the mode says otherwise). */
export function researchCurrency(mode: ModeData): string {
  return mode.rules.research.currency;
}

/** Drops every amount of a resource the mode does not have (the end of every command and round). */
export function pruneResources(state: GameState, mode: ModeData): void {
  for (const p of Object.values(state.players)) {
    for (const id of Object.keys(p.resources)) if (!hasResource(mode, id)) delete p.resources[id];
  }
}

/** The same for a per-resource record (flows, income, harvest). */
export function onlyModeResources<T>(mode: ModeData, rec: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(rec).filter(([id]) => hasResource(mode, id)));
}
