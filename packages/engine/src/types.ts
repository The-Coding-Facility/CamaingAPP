import type { PriceList } from "@warforge/shared";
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
  /** Disease (spec §9.16): the field produces less and spreads it. */
  infected?: boolean;
  /** Produces nothing up to and including this round (catastrophes, collapses). */
  blockedUntil?: number;
  /** Unrest: produces nothing up to and including this round. */
  unrestUntil?: number;
  /** 0.10.0: building slots added by operations (Prospecting). */
  extraSlots?: number;
  /** 0.10.0: once-per-field operations already done here. */
  opsDone?: string[];
}

/** An operation running on a field (0.10.0). */
export interface OperationState {
  id: string;
  playerId: PlayerId;
  fieldId: FieldId;
  operationId: string;
  /** Rounds until it pays out. */
  roundsLeft: number;
}

import type { CampaignSettings } from "@warforge/shared";
import type { RngState } from "./rng.js";

/** A decree issued or revoked with a delay (0.9.0). */
export interface PendingDecree {
  decreeId: string;
  /** true = it becomes active, false = it ends. */
  on: boolean;
  /** The round the change takes effect. */
  round: number;
}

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
  /**
   * Edicts: round each edict can be used again, uses so far, active decrees, and decree changes
   * waiting for their round (0.9.0: `round` = the round the change takes effect).
   */
  edicts: { cooldowns: Record<string, number>; uses: Record<string, number>; decrees: string[]; pending: PendingDecree[] };
  /** Temporary modifiers from interventions, rituals and events. */
  effects: ActiveEffect[];
  /** Team chosen by the host (with the campaign's teams setting). */
  team: string | null;
  /** Resources at the start of each round (economy log), newest last. */
  history: { round: number; resources: Record<string, number> }[];
  /** Realms this player's spies watch. */
  spying: { playerId: PlayerId; untilRound: number }[];
  /** Soldiers destroyed in battle, newest last (revival rituals). */
  fallen: Soldier[];
  /** Abilities: round from which each active ability can be used again. */
  abilityCooldowns: Record<string, number>;
  /** 0.10.0: morale from battles won and lost (modes with morale). */
  moraleRecord?: number;
  /** 0.10.0: land revealed by operations (Orbital survey) until a round. */
  reveals?: { fieldId: FieldId; range: number; untilRound: number }[];
}

/** Realm modifiers; numbers of all active sources add up. */
export type Mods = import("@warforge/modes").Mods;

export interface ActiveEffect {
  /** Edict, decree or event id. */
  source: string;
  mods: Partial<Mods>;
  /** Counts from this round … */
  fromRound: number;
  /** … up to and including this round. */
  untilRound: number;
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
  /** 0.10.0: armies fight; the start wagon and food convoys never do. Absent = army. */
  kind?: "army" | "wagon" | "convoy";
  /** 0.10.0: food ships carried, and the food on board. */
  ships?: number;
  cargo?: number;
  name: string;
  fieldId: FieldId;
  soldiers: Soldier[];
  /** Fields this force will march through at the end of the round, in order. */
  plannedPath: FieldId[];
  /** Paid moves this round (free Forced March steps do not count). */
  movesThisRound: number;
  /** Forced March: free moves left this round. */
  freeMoves?: number;
  /** Indices of plannedPath steps that were free (refunded as free when cancelled). */
  freeSteps?: number[];
  /** Supply per good: switched on, and rounds in a row it was paid. */
  supply: Record<string, { on: boolean; streak: number }>;
  infected?: boolean;
}

export interface Recruitment {
  id: string;
  playerId: PlayerId;
  fieldId: FieldId;
  /** Building instance (capital or outpost) that recruits. */
  siteId: string;
  soldier: Soldier;
  roundsLeft: number;
  /** 0.12.0: waits for approval (does not count down). */
  pending?: boolean;
}

/** 0.12.0: a purchase waiting for the host's (or the deputy's) approval. */
export interface PurchaseRequest {
  id: string;
  playerId: PlayerId;
  kind: "recruit" | "upgrade";
  round: number;
  /** What was paid for it. */
  price: number;
  recruitmentId?: string;
  forceId?: ForceId;
  soldierId?: string;
  /** Upgrade: what the soldier gets once approved. */
  change?: { points: number; equipment: Gear[] };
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

/** 0.12.0: a neutral base; it sends out armies by chance. */
export interface NeutralBase {
  id: string;
  fieldId: FieldId;
}

/** 0.12.0: a bot army that roams the map one step a round and attacks the forces it walks into. */
export interface NeutralArmy {
  id: string;
  fieldId: FieldId;
  points: number;
  baseId?: string;
}

export interface Battle {
  id: string;
  round: number;
  fieldId: FieldId;
  sides: BattleSide[];
  /** Neutral camp fights: the neutral force's points. */
  neutralPoints?: number;
  /** 0.12.0: a fight with a neutral army or base (the neutral side's points are on its side). */
  neutral?: { kind: "army" | "base"; id: string };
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

export type TreatyKind = import("@warforge/modes").TreatyKind;

/** A diplomatic offer on its way (spec §9.17). */
export interface Offer {
  id: string;
  from: PlayerId;
  to: PlayerId;
  kind: TreatyKind | "swap" | "negotiations";
  /** Swap: what the sender gives and wants. */
  give?: Record<string, number>;
  get?: Record<string, number>;
  arrivesRound: number;
  byHost: boolean;
}

/** Two realms that opened negotiations: each may build one embassy in the other (0.7.0). */
export interface Negotiation {
  parties: [PlayerId, PlayerId];
  since: number;
}

/** An embassy of `ownerId` on a field of `hostId` (0.7.0); finished from `readyRound` on. */
export interface Embassy {
  id: string;
  ownerId: PlayerId;
  hostId: PlayerId;
  fieldId: FieldId;
  readyRound: number;
  extensions: string[];
}

export interface Treaty {
  id: string;
  kind: TreatyKind;
  parties: [PlayerId, PlayerId];
  since: number;
  /** Set when cancelled: it still holds up to and including this round. */
  endsRound: number | null;
}

/** Resources on their way to another realm. */
export interface Shipment {
  id: string;
  from: PlayerId;
  to: PlayerId;
  resources: Record<string, number>;
  arrivesRound: number;
}

export interface Quest {
  id: string;
  name: string;
  story: string;
  objective: string;
  reward: Record<string, number>;
  penalty: Record<string, number>;
  participants: PlayerId[];
  visibleTo: PlayerId[] | "all";
  /** The quest fails when this round ends unfinished (null = no time limit). */
  deadlineRound: number | null;
  /** Players see it from this round on. */
  showFromRound: number;
  status: "open" | "done" | "failed";
  /** Set for a start mission: its texts come from the mode (both languages). */
  missionId?: string;
}

export type Speaker = PlayerId | "host";

export interface Message {
  id: string;
  round: number;
  /** Order of messages. */
  seq: number;
  from: Speaker;
  channel: "direct" | "proclamation" | "prayer";
  /** Direct messages: the recipient ("host" for answers to the host). */
  to: Speaker | null;
  text: string;
  /** 0.12.0: a notice of the app itself (shown in the reader's language), e.g. "priceListUpdated". */
  notice?: string;
}

export interface Appointment {
  id: string;
  title: string;
  /** ISO date and time. */
  at: string;
  createdBy: Speaker;
  invitees: Speaker[];
  responses: Record<string, "pending" | "accepted" | "declined">;
  battleId: string | null;
  /** A counter-proposal names the appointment it answers. */
  counterOf: string | null;
}

export interface GameState {
  /** 1 = v0.1 save, 2 = economy (v0.2), 3 = military, 4 = realm; older saves are migrated on load. */
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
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
  /** Routes maps (0.10.0): the routes between planets; absent on hex maps. */
  routes?: [FieldId, FieldId][];
  players: Record<PlayerId, PlayerState>;
  forces: Record<ForceId, ForceState>;
  recruitments: Recruitment[];
  /** 0.12.0: purchases waiting for approval. */
  approvals?: PurchaseRequest[];
  /** 0.12.0: the campaign's price list, and a new one waiting for the next round change. */
  priceList?: PriceList | null;
  /** 0.12.0: neutral bases and the armies they send out (only with the neutrals setting). */
  neutrals?: { bases: NeutralBase[]; armies: NeutralArmy[] };
  pendingPriceList?: { list: PriceList | null };
  merges: Merge[];
  battles: Battle[];
  merchants: MerchantOffer[];
  /** Round in which each field was last attacked (defender reinforcement range). */
  lastAttacked: Record<FieldId, number>;
  log: GameEvent[];
  diplomacy: { offers: Offer[]; treaties: Treaty[]; shipments: Shipment[]; negotiations: Negotiation[]; embassies: Embassy[] };
  quests: Quest[];
  messages: Message[];
  appointments: Appointment[];
  /** Set when the campaign ends with a victory. */
  winners: PlayerId[];
  /** Spread Rumors (no world market) and Ceasefire (no entering the caster's land), active up to untilRound. */
  bans: Ban[];
  /** 0.10.0: operations running on fields. */
  operations?: OperationState[];
  /** 0.10.0: food ships paid for this round, launched at its end. */
  shipOrders?: { id: string; playerId: PlayerId; fieldId: FieldId; count: number }[];
  /** Start missions: what each player was offered and what they picked (secret). */
  missions: { offers: Record<PlayerId, string[]>; chosen: Record<PlayerId, string> };
}

export interface Ban {
  kind: "rumor" | "ceasefire";
  by: PlayerId;
  target: PlayerId;
  untilRound: number;
}
