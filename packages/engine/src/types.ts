import type { Axial } from "./hex.js";

export type PlayerId = string;
export type FieldId = string;
export type ForceId = string;

export interface BuildingInstance {
  /** Unique within the game ("b<n>"). */
  id: string;
  typeId: string;
  level?: string;
  /** Finished extensions. */
  extensions: string[];
  /** Rounds until the building is finished; absent or 0 = finished. */
  roundsLeft?: number;
  pendingExtensions?: { id: string; roundsLeft: number }[];
  /** Parts switched off by the owner: "self" or extension ids. Switched-off parts need no workers and produce nothing. */
  off?: string[];
}

export interface FieldState extends Axial {
  id: FieldId;
  /** Current terrain (may differ from baseTerrain while a season transform is active). */
  terrain: string;
  baseTerrain: string;
  ownerId: PlayerId | null;
  /** Control per player in % (0–100) on unclaimed fields. */
  controlBy: Record<PlayerId, number>;
  road: boolean;
  buildings: BuildingInstance[];
  camp: boolean;
}

import type { CampaignSettings } from "@warforge/shared";
import type { RngState } from "./rng.js";

export interface PlayerState {
  id: PlayerId;
  name: string;
  factionId: string;
  color: string;
  ap: number;
  resources: Record<string, number>;
  ready: boolean;
  eliminated: boolean;
  /** Fields this player has ever seen. */
  explored: FieldId[];
  /** Finished research nodes and nodes paid this round (finished when the next round starts). */
  research: { done: string[]; pending: string[] };
  capitalUpgrade?: { level: string; roundsLeft: number };
  /** Rounds counted toward the next population growth. */
  growthTimer: number;
  /** Rounds in a row without enough food. */
  starvingRounds: number;
}

export interface ForceState {
  id: ForceId;
  ownerId: PlayerId;
  name: string;
  fieldId: FieldId;
  characters: number;
  units: number;
  /** Fields this force will march through at the end of the round, in order. */
  plannedPath: FieldId[];
  movesThisRound: number;
}

export interface GameEvent {
  round: number;
  kind: string;
  visibleTo: PlayerId[] | "all";
  data: Record<string, unknown>;
}

export interface GameState {
  /** 1 = v0.1 save (migrated on load), 2 = economy. */
  version: 1 | 2;
  /** Counter for unique ids (buildings). */
  seq: number;
  /** Current world-market price per tradable resource. */
  market: Record<string, number>;
  modeId: string;
  settings: CampaignSettings;
  round: number;
  phase: "orders" | "intermission" | "ended";
  weather: { current: string; next: string };
  /** Weather effects collected since the last harvest, per working food building (spec §9.7). */
  harvestWeather?: number;
  rng: RngState;
  fields: Record<FieldId, FieldState>;
  fieldOrder: FieldId[];
  players: Record<PlayerId, PlayerState>;
  forces: Record<ForceId, ForceState>;
  log: GameEvent[];
}
