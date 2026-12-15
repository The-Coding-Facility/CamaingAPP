import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadMode, type ModeData } from "@warforge/modes";

const CROWNS = join(import.meta.dirname, "..", "..", "..", "modes", "crowns-and-blades");

const STARFALL = join(import.meta.dirname, "..", "..", "..", "modes", "starfall");
let cachedStarfall: ModeData | undefined;
/** The real Starfall data (0.10.0), loaded once per test file. */
export function starfall(): ModeData {
  if (cachedStarfall) return cachedStarfall;
  const files = Object.fromEntries(readdirSync(STARFALL).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(STARFALL, f), "utf8")]));
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  cachedStarfall = res.mode;
  return cachedStarfall;
}

const BURNING = join(import.meta.dirname, "..", "..", "..", "modes", "burning-worlds");
let cachedBurning: ModeData | undefined;
/** The real Burning Worlds data (0.11.0), loaded once per test file. */
export function burningWorlds(): ModeData {
  if (cachedBurning) return cachedBurning;
  const files = Object.fromEntries(readdirSync(BURNING).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(BURNING, f), "utf8")]));
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  cachedBurning = res.mode;
  return cachedBurning;
}

let cached: ModeData | undefined;
/** The real Crowns and Blades data, loaded once per test file. */
export function crowns(): ModeData {
  if (cached) return cached;
  const files = Object.fromEntries(readdirSync(CROWNS).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(CROWNS, f), "utf8")]));
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  cached = res.mode;
  return cached;
}

/**
 * Crowns and Blades with a start roster. The shipped mode starts without an army (owner's call),
 * but a mode may still give every realm forces at the capital; military tests use this one.
 */
export function armedCrowns(): ModeData {
  const mode = structuredClone(crowns());
  mode.units.startForces = [
    {
      name: { en: "Vanguard", de: "Vorhut" },
      soldiers: [
        { kind: "character", name: "Captain", typeId: "infantry", models: 1, points: 80 },
        { kind: "unit", name: "Spearmen", typeId: "infantry", models: 10, points: 80 },
        { kind: "unit", name: "Archers", typeId: "infantry", models: 10, points: 90 },
      ],
    },
  ];
  return mode;
}

import type { CampaignSettings } from "@warforge/shared";
import { encodeMapKey } from "../src/mapkey.js";

export function settings(over: Partial<CampaignSettings> = {}, mapOver: { seed?: number; hexCount?: number } = {}): CampaignSettings {
  const mode = crowns();
  return {
    playerCount: 4, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: false,
    randomSpawn: false, teams: false, advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false,
    merchantThreshold: 800, campaignTheme: "player", startVariant: "castle", victory: "annihilation",
    mapKey: encodeMapKey({ seed: mapOver.seed ?? 777, ...mode.mapgen.defaults, hexCount: mapOver.hexCount ?? 50 }),
    labels: {},
    ...over,
  };
}

export const PLAYERS = [
  { id: "A", name: "Anna", factionId: "humans_1", color: "#e8545b" },
  { id: "B", name: "Brand", factionId: "orcs", color: "#5b8fd1" },
  { id: "C", name: "Cleo", factionId: "dwarfs", color: "#4fbf6a" },
  { id: "D", name: "Dorn", factionId: "rats", color: "#e2c044" },
];

import type { FieldState, GameState } from "../src/types.js";

/**
 * A hand-built game on a radius-3 hex disc of plains centered on 0,0.
 * Field ids are "q,r". Player A has a force "a1" at 0,0; player B a force "b1" at 3,0.
 * It is shaped like a v0.1 save (no economy fields): the engine migrates it on use.
 */
export function fixtureGame(opts: { round?: number; weather?: string; terrain?: Record<string, string>; roads?: string[]; ap?: number } = {}): GameState {
  const fields: Record<string, FieldState> = {};
  const order: string[] = [];
  for (let q = -3; q <= 3; q++)
    for (let r = Math.max(-3, -q - 3); r <= Math.min(3, -q + 3); r++) {
      const id = `${q},${r}`;
      const t = opts.terrain?.[id] ?? "plains";
      fields[id] = { id, q, r, terrain: t, baseTerrain: t === "frozen_river" ? "river" : t, ownerId: null, controlBy: {}, road: opts.roads?.includes(id) ?? false, buildings: [], camp: false };
      order.push(id);
    }
  const base = { ap: opts.ap ?? 6, ready: false, eliminated: false, explored: [] as string[] };
  const v1 = {
    version: 1,
    modeId: "crowns-and-blades",
    settings: settings({ maxAp: 30 }),
    round: opts.round ?? 1,
    phase: "orders",
    weather: { current: opts.weather ?? "calm", next: "calm" },
    rng: { seed: 1, n: 0 },
    fields,
    fieldOrder: order,
    players: {
      A: { id: "A", name: "Anna", factionId: "humans_1", color: "#e8545b", resources: { gold: 500, prestige: 20 }, ...base },
      B: { id: "B", name: "Brand", factionId: "orcs", color: "#5b8fd1", resources: { gold: 500, prestige: 20 }, ...base },
    },
    forces: {
      a1: { id: "a1", ownerId: "A", name: "Vanguard", fieldId: "0,0", characters: 1, units: 2, plannedPath: [], movesThisRound: 0 },
      b1: { id: "b1", ownerId: "B", name: "Raiders", fieldId: "3,0", characters: 1, units: 2, plannedPath: [], movesThisRound: 0 },
    },
    log: [],
  };
  return v1 as unknown as GameState;
}
