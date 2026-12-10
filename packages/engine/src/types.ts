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
  /** Armory: items bought from merchants. */
  items: Item[];
}

/** A piece of equipment or a skill: reusable by name. */
export interface Gear {
  name: string;
  description: string;
}

/** An item bought from a merchant, kept in the player's armory. */
export interface Item extends Gear {
  /** Unit types that may carry it (empty = everyone). */
  equippableFor: string[];
}

export interface Wound {
  /** Injury table entry, e.g. "2d6:4". */
  text: string;
  roll: number;
  /** Rounds until healed; null = permanent. */
  roundsLeft: number | null;
  /** Healing collected toward the next round (healing bonuses and potions). */
  progress?: number;
}

/** A character or a unit (spec §9.13). Gold price = points. */
export interface Soldier {
  id: string;
  kind: "character" | "unit";
  name: string;
  typeId: string;
  heroType?: string;
  models: number;
  points: number;
  equipment: Gear[];
  skills: Gear[];
  notes?: string;
  /** Rounds this soldier cannot fight (below half strength, regrouping, forged in pain). */
  unavailableRounds?: number;
  /** Round in which that started (that round's end does not count). */
  outSince?: number;
  wounds: Wound[];
  experience?: number;
}

export interface ForceState {
  id: ForceId;
  ownerId: PlayerId;
  name: string;
  fieldId: FieldId;
  soldiers: Soldier[];
  /** Fields this force will march through at the end of the round, in order. */
  plannedPath: FieldId[];
  movesThisRound: number;
  /** Supply per good: switched on, and rounds in a row it was paid. */
  supply: Record<string, { on: boolean; streak: number }>;
}

export interface Recruitment {
  id: string;
  playerId: PlayerId;
  fieldId: FieldId;
  /** Building instance (capital or outpost) that recruits. */
  siteId: string;
  soldier: Soldier;
  roundsLeft: number;
}

/** Soldiers that become one force at the end of the round. */
export interface Merge {
  id: string;
  playerId: PlayerId;
  fieldId: FieldId;
  soldierIds: string[];
  name: string;
}

export type Outcome = "survived" | "belowHalf" | "destroyed" | "fallen";

export interface BattleSide {
  playerId: PlayerId | "neutral";
  role: "attacker" | "defender";
  forceIds: ForceId[];
  /** Where each attacking force came from (it stays there unless it wins). */
  from: Record<ForceId, FieldId>;
  points: number;
  retreated?: boolean;
}

export interface BattleReport {
  winner: PlayerId | "neutral" | "draw";
  outcomes: Record<string, Outcome>;
}

export interface Fate {
  /** D3 for a fallen character, D6 for a destroyed unit. */
  first?: number;
  /** 2D6 for a character whose D3 asked for it. */
  second?: number;
  rerolled?: boolean;
  done: boolean;
}

export interface Battle {
  id: string;
  round: number;
  fieldId: FieldId;
  sides: BattleSide[];
  /** Neutral camp fights: the neutral force's points. */
  neutralPoints?: number;
  reports: Record<PlayerId, BattleReport>;
  result?: BattleReport;
  fates: Record<string, Fate>;
  choice?: "takeOver" | "plunder";
  status: "open" | "decided" | "resolved";
}

export interface MerchantLine {
  id: string;
  resourceId?: string;
  item?: Item;
  price: number;
  left: number;
}

export interface MerchantOffer {
  id: string;
  playerId: PlayerId;
  type: "A" | "B" | "C";
  /** The offer disappears when this round ends. */
  expiresRound: number;
  lines: MerchantLine[];
}

export interface GameEvent {
  round: number;
  kind: string;
  visibleTo: PlayerId[] | "all";
  data: Record<string, unknown>;
}

export interface GameState {
  /** 1 = v0.1 save, 2 = economy (v0.2), 3 = military; older saves are migrated on load. */
  version: 1 | 2 | 3;
  /** Counter for unique ids (buildings, soldiers, forces, battles …). */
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
  recruitments: Recruitment[];
  merges: Merge[];
  battles: Battle[];
  merchants: MerchantOffer[];
  /** Round in which each field was last attacked (defender reinforcement range). */
  lastAttacked: Record<FieldId, number>;
  log: GameEvent[];
}
