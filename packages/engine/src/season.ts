import type { ModeData, SeasonDef } from "@warforge/modes";
import { pickWeighted } from "./rng.js";
import type { GameState } from "./types.js";

export function seasonOf(round: number, mode: ModeData): SeasonDef {
  const idx = Math.floor((round - 1) / mode.rules.seasons.roundsPerSeason) % mode.seasons.length;
  return mode.seasons[idx]!;
}

/** Rolls a weather id using the game's RNG (advances `state.rng`). */
export function rollWeather(state: GameState, mode: ModeData): string {
  return pickWeighted(
    state.rng,
    Object.entries(mode.weather).map(([id, w]) => ({ value: id, weight: w.chance })),
  );
}
