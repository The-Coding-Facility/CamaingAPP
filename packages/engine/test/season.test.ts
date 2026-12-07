import { describe, expect, it } from "vitest";
import { rollWeather, seasonOf } from "../src/season.js";
import { createGame } from "../src/game.js";
import { PLAYERS, crowns, settings } from "./helpers.js";

const mode = crowns();

describe("seasons", () => {
  it.each([[1, "spring"], [3, "spring"], [4, "summer"], [7, "autumn"], [10, "winter"], [12, "winter"], [13, "spring"]])("round %d is %s", (round, id) => {
    expect(seasonOf(round as number, mode).id).toBe(id);
  });
});

describe("weather", () => {
  it("follows the 70/15/5/5/5 table", () => {
    const game = createGame({ mode, settings: settings(), players: PLAYERS });
    const counts: Record<string, number> = {};
    const N = 10000;
    for (let i = 0; i < N; i++) {
      const w = rollWeather(game, mode);
      counts[w] = (counts[w] ?? 0) + 1;
    }
    const expected: Record<string, number> = { calm: 70, rain: 15, thunderstorm: 5, sandstorm: 5, arcane_storm: 5 };
    for (const [k, pct] of Object.entries(expected)) expect(Math.abs(((counts[k] ?? 0) / N) * 100 - pct)).toBeLessThan(2);
  });
});
