import { createGame, encodeMapKey, weightKeys, type GameState } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { harnessSettings } from "./campaign-harness.js";

let cached: ModeData | undefined;
/** The shipped Starfall mode (0.10.0). */
export const starfallMode = () => (cached ??= loadBundledModes().starfall!);

/** Anna (p1, Imperium 1) and Brand (p2, Xenos 1) on a small galaxy. */
export function galaxyState(prepare?: (s: GameState) => void, over: Partial<CampaignSettings> = {}): GameState {
  const mode = starfallMode();
  const s = createGame({
    mode,
    settings: { ...harnessSettings, startingGold: 2000, mapKey: encodeMapKey({ seed: 31, ...mode.mapgen.defaults, hexCount: 24 }, weightKeys(mode)), ...over },
    players: [
      { id: "p1", name: "Anna", factionId: "imperium_1", color: "#e8545b" },
      { id: "p2", name: "Brand", factionId: "xenos_1", color: "#5b8fd1" },
    ],
  });
  prepare?.(s);
  return s;
}

export const capitalField = (s: GameState, pid: string) => Object.values(s.fields).find((f) => f.ownerId === pid && f.buildings.some((b) => b.typeId === "capital"))!;

export const troopers = (id = "s1") => ({ id, kind: "unit" as const, name: "Troopers", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] });
