import { describe, expect, it } from "vitest";
import { createGame } from "../src/game.js";
import { migrateState } from "../src/migrate.js";
import { PLAYERS, crowns, fixtureGame, settings } from "./helpers.js";

const mode = crowns();
const emptyRealm = { edicts: { cooldowns: {}, uses: {}, decrees: [], pending: [] }, effects: [], team: null, history: [], spying: [], fallen: [] };

describe("realm state (v4)", () => {
  it("opens an old save with empty realm data", () => {
    const s = migrateState(fixtureGame(), mode);
    expect(s.version).toBe(7);
    expect(s.diplomacy).toEqual({ offers: [], treaties: [], shipments: [], negotiations: [], embassies: [] });
    expect(s.quests).toEqual([]);
    expect(s.messages).toEqual([]);
    expect(s.appointments).toEqual([]);
    expect(s.winners).toEqual([]);
    expect(s.players.A).toMatchObject(emptyRealm);
    expect(s.settings).toMatchObject({ inactiveHost: false, dominationPct: 60, roundLimit: 36 });
  });

  it("starts a new game with empty realm data", () => {
    const s = createGame({ mode, settings: settings(), players: PLAYERS });
    expect(s.version).toBe(7);
    expect(s.diplomacy.offers).toEqual([]);
    expect(s.players.A).toMatchObject(emptyRealm);
    expect(s.settings.inactiveHost).toBe(false);
  });
});
