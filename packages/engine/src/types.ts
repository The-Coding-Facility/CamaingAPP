import type { Axial } from "./hex.js";

export type PlayerId = string;
export type FieldId = string;
export type ForceId = string;

export interface BuildingInstance {
  typeId: string;
  level?: string;
  extensions: string[];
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
  version: 1;
  modeId: string;
  settings: CampaignSettings;
  round: number;
  phase: "orders" | "intermission" | "ended";
  weather: { current: string; next: string };
  rng: RngState;
  fields: Record<FieldId, FieldState>;
  fieldOrder: FieldId[];
  players: Record<PlayerId, PlayerState>;
  forces: Record<ForceId, ForceState>;
  log: GameEvent[];
}
