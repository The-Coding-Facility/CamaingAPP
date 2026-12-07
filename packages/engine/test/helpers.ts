import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadMode, type ModeData } from "@warforge/modes";

const CROWNS = join(import.meta.dirname, "..", "..", "..", "modes", "crowns-and-blades");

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

import type { CampaignSettings } from "@warforge/shared";
import { encodeMapKey } from "../src/mapkey.js";

export function settings(over: Partial<CampaignSettings> = {}, mapOver: { seed?: number; hexCount?: number } = {}): CampaignSettings {
  const mode = crowns();
  return {
    playerCount: 4, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: false,
    randomSpawn: false, teams: false, advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false,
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
