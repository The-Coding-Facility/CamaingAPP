import type { PriceList } from "@warforge/shared";
import { mayDecide } from "./approvals.js";
import { hasResource } from "./resources.js";
import type { ModeData } from "@warforge/modes";
import { allEffects, forcePoints, forceShape, unitLimits } from "./army.js";
import { forceIsMerging, recruitmentSites } from "./army-commands.js";
import { battleInfo, type BattleInfo } from "./battle.js";
import { choiceNeeded } from "./battle-commands.js";
import { supplyCost } from "./round-army.js";
import { capitalOf, economyOf, type Economy } from "./economy.js";
import { migrateState, startPrices } from "./migrate.js";
import { seasonOf } from "./season.js";
import type { Mods } from "@warforge/modes";
import { edictBlocker, edictCost } from "./edicts.js";
import { realmMods } from "./realm.js";
import { score } from "./victory.js";
import type { Appointment, Ban, Embassy, Message, Negotiation, Offer, Quest, Shipment, Treaty } from "./types.js";
import type { Battle, BuildingInstance, FieldId, FieldState, ForceState, GameEvent, GameState, Merge, MerchantOffer, OperationState, PlayerId, PlayerState, Recruitment, Soldier } from "./types.js";
import { fieldEffects, hasRoad, realmMorale } from "./operations.js";
import { forceFoodNeed, isSupplied, shipCapacity, shipCost } from "./supply-ships.js";
import { isBuilt, visibleFieldIds } from "./vision.js";
import { controlGain } from "./control.js";
import { abilitiesOf, type AbilityOption } from "./abilities.js";
import { armyAt } from "./neutrals.js";

export type FieldStage = "natural" | "claimed" | "built" | "full";

export interface FieldView {
  id: FieldId;
  q: number;
  r: number;
  terrain: string | "unknown";
  visibility: "visible" | "explored" | "unexplored";
  ownerId: PlayerId | null | "unknown";
  /** Viewer's control in %: own claimed 100, enemy claimed -100. null = unknown. */
  control: number | null;
  /** 0.8.0: control the viewer gains here per round (visible unclaimed fields, players only). */
  controlGain?: number;
  stage: FieldStage | "unknown";
  road: boolean | null;
  /** Own fields (and the host) get full details; others only finished buildings: type, level, extensions. */
  buildings: BuildingView[] | null;
  camp: boolean | null;
  /** Visible fields only: disease and blocked production. */
  infected?: boolean;
  blocked?: boolean;
  /** 0.10.0: slots added by operations; once-per-field operations done here (own fields). */
  extraSlots?: number;
  opsDone?: string[];
}

export type BuildingView = Pick<BuildingInstance, "typeId" | "level" | "extensions"> & Partial<Pick<BuildingInstance, "id" | "roundsLeft" | "pendingExtensions" | "off">>;

/** The viewer's own player data plus their economy and armies. */
export type MeView = PlayerState & {
  /** 0.13.0: the realm's bonuses from faction abilities and researched entries (effect key → sum). */
  bonuses: Record<string, number>;
  economy: Economy;
  capitalLevel: string | null;
  recruitments: Recruitment[];
  merges: Merge[];
  merchants: MerchantOffer[];
  recruitSites: ReturnType<typeof recruitmentSites>;
  unitLimits: ReturnType<typeof unitLimits>;
  /** Interventions and own rituals with their current cost and what blocks them. */
  edictOptions: EdictOption[];
  mods: Mods;
  /** Researched abilities (spec §9.12). */
  abilities: AbilityOption[];
  /** Start missions to choose from (null when none were offered or one was chosen). */
  missionOffers: string[] | null;
  /** 0.10.0: own running operations; morale (null in modes without morale). */
  operations: OperationState[];
  /** 0.10.0: realm morale (battle record, inherited `moraleRecord`, plus buildings); null in modes without morale. */
  morale: number | null;
  /** 0.10.0 (modes with food ships): food per ship, and own shipyards with the cost of one ship there. */
  shipCapacity: number | null;
  shipyards: { fieldId: FieldId; cost: Record<string, number> }[];
  /** Ships paid for this round. */
  shipOrders: NonNullable<GameState["shipOrders"]>;
};

export interface EdictOption {
  id: string;
  kind: "intervention" | "ritual";
  cost: Record<string, number>;
  blocker: string | null;
  /** Round in which it can be used again (when cooling down). */
  readyRound: number | null;
}

export interface BattleSideView {
  playerId: PlayerId | "neutral";
  role: "attacker" | "defender";
  forceIds: string[];
  points: number;
  retreated: boolean;
}

/**
 * A battle as one viewer sees it: involved players and the host get everything (enemy rosters included),
 * players who can see the field only that a battle happens there (`limited`).
 */
export interface BattleView {
  id: string;
  fieldId: FieldId;
  playerIds: PlayerId[];
  limited: boolean;
  sides: BattleSideView[] | null;
  rosters: Record<string, { name: string; ownerId: PlayerId; soldiers: Soldier[] }> | null;
  info: BattleInfo | null;
  reports: Battle["reports"] | null;
  result: Battle["result"] | null;
  fates: Battle["fates"] | null;
  choice: Battle["choice"] | null;
  choiceNeeded: boolean;
  status: Battle["status"];
  neutralPoints: number | null;
  /** 0.12.0: a fight with a neutral army or base. */
  neutralKind: "army" | "base" | null;
}

export interface ForceView {
  id: string;
  ownerId: PlayerId;
  /** 0.10.0: army, wagon (start variant) or convoy (food ships). */
  kind: "army" | "wagon" | "convoy";
  name: string | null;
  fieldId: FieldId;
  shape: "circle" | "triangle" | "square";
  characters: number | null;
  units: number | null;
  plannedPath: FieldId[] | null;
  movesThisRound: number | null;
  /** Forced March: free moves left this round (own forces only). */
  freeMoves: number | null;
  /** Own forces (and the host) only. */
  soldiers: Soldier[] | null;
  points: number | null;
  supply: ForceState["supply"] | null;
  /** Goods one round of supply would cost, per good. */
  supplyCost: Record<string, number> | null;
  merging: boolean | null;
  /** 0.10.0 (own forces, modes with food ships): ships and food on board, fed by the realm here, food per round in hostile land. */
  ships: number | null;
  cargo: number | null;
  supplied: boolean | null;
  foodNeed: number | null;
}

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  factionId: string;
  color: string;
  ready: boolean;
  eliminated: boolean;
  /** Claimed fields; only for the viewer themself and the host. */
  claimed: number | null;
  /** Only for the viewer themself and the host. */
  resources: Record<string, number> | null;
  population: { total: number; cap: number } | null;
  researchDone: number | null;
  team: string | null;
  /** Round-limit score: for the host and once the campaign has ended. */
  score: number | null;
}

export interface PlayerView {
  round: number;
  phase: GameState["phase"];
  season: string;
  weather: { current: string; next: string };
  isHost: boolean;
  me: MeView | null;
  players: PublicPlayer[];
  fields: FieldView[];
  /** Routes maps (0.10.0): routes whose both ends the viewer knows (the host: all). Empty on hex maps. */
  routes: [FieldId, FieldId][];
  forces: ForceView[];
  log: GameEvent[];
  mapKey: string;
  /** World-market prices (current and start) of tradable resources. */
  market: { prices: Record<string, number>; start: Record<string, number> };
  battles: BattleView[];
  diplomacy: { offers: Offer[]; treaties: Treaty[]; shipments: Shipment[]; negotiations: Negotiation[]; embassies: Embassy[] };
  quests: Quest[];
  messages: Message[];
  appointments: Appointment[];
  winners: PlayerId[];
  /** Rumors and ceasefires the viewer cast or is hit by (the host sees all). */
  bans: Ban[];
  /** Start missions of all players (host only). */
  missions: GameState["missions"] | null;
  /** 0.12.0: purchases waiting for approval — the viewer's own and those the viewer may decide. */
  approvals: ApprovalView[];
  /** 0.12.0: the campaign's price list (everybody sees all of it), and whether a new one waits for the round change. */
  priceList: PriceList | null;
  pendingPriceList: boolean;
  /** 0.12.0: neutral bases and armies on fields the viewer sees. */
  neutrals: { bases: { id: string; fieldId: FieldId }[]; armies: { id: string; fieldId: FieldId; points: number }[] };
}

export interface ApprovalView {
  id: string;
  playerId: PlayerId;
  kind: "recruit" | "upgrade";
  round: number;
  price: number;
  canDecide: boolean;
  soldier: { name: string; kind: Soldier["kind"]; typeId: string; models: number; points: number } | null;
  change: { points: number; equipment: { name: string; description: string }[] } | null;
}

/** 0.12.0: the requests a viewer sees (own ones, and the ones it may decide; the host all). */
function approvalViews(state: GameState, viewer: PlayerId | "host"): ApprovalView[] {
  return (state.approvals ?? [])
    .map((r) => ({ r, canDecide: mayDecide(state, viewer, r) }))
    .filter(({ r, canDecide }) => canDecide || r.playerId === viewer)
    .map(({ r, canDecide }) => {
      const soldier = r.recruitmentId ? state.recruitments.find((x) => x.id === r.recruitmentId)?.soldier : state.forces[r.forceId ?? ""]?.soldiers.find((x) => x.id === r.soldierId);
      return {
        id: r.id,
        playerId: r.playerId,
        kind: r.kind,
        round: r.round,
        price: r.price,
        canDecide,
        soldier: soldier ? { name: soldier.name, kind: soldier.kind, typeId: soldier.typeId, models: soldier.models, points: soldier.points } : null,
        change: r.change ? structuredClone(r.change) : null,
      };
    });
}

export function fieldStage(field: FieldState, mode: ModeData): FieldStage {
  if (!field.ownerId) return "natural";
  if (!isBuilt(field)) return "claimed";
  const t = mode.terrain[field.terrain];
  const slotted = field.buildings.filter((b) => b.typeId !== "settlement" && b.typeId !== "capital" && !b.roundsLeft);
  const slots = (t?.slots ?? 0) + (t?.bonusSlots ?? 0) + (field.extraSlots ?? 0);
  if (slots > 0 && slotted.length >= slots && slotted.every((b) => b.extensions.length >= 2)) return "full";
  return "built";
}


export function projectFor(input: GameState, mode: ModeData, viewer: PlayerId | "host"): PlayerView {
  const state = migrateState(input, mode);
  const isHost = viewer === "host";
  // The host, spectators (eliminated realms) and everyone after the end see the whole map.
  const all = isHost || state.phase === "ended" || !!state.players[viewer]?.eliminated;
  const visible = all ? new Set(state.fieldOrder) : visibleFieldIds(state, mode, viewer);
  const explored = isHost ? visible : new Set(state.players[viewer]?.explored ?? []);

  const fields: FieldView[] = state.fieldOrder.map((id) => {
    const f = state.fields[id]!;
    if (visible.has(id)) {
      const control = f.ownerId ? (isHost || f.ownerId === viewer ? 100 : -100) : isHost ? null : (f.controlBy[viewer] ?? 0);
      const full = isHost || f.ownerId === viewer;
      const buildings: BuildingView[] = full
        ? structuredClone(f.buildings)
        : f.buildings.filter((b) => !b.roundsLeft).map((b) => ({ typeId: b.typeId, ...(b.level ? { level: b.level } : {}), extensions: [...b.extensions] }));
      const blocked = (f.blockedUntil ?? 0) >= state.round || (f.unrestUntil ?? 0) >= state.round || !!armyAt(state, f.id);
      const gain = f.ownerId === null && !isHost && state.players[viewer] ? { controlGain: controlGain(state, mode, viewer, id) } : {};
      const extra = { ...(f.extraSlots ? { extraSlots: f.extraSlots } : {}), ...(full && f.opsDone?.length ? { opsDone: [...f.opsDone] } : {}) };
      return { id, q: f.q, r: f.r, terrain: f.terrain, visibility: "visible", ownerId: f.ownerId, control, stage: fieldStage(f, mode), road: hasRoad(state, mode, f), buildings, camp: f.camp, ...gain, ...extra, ...(f.infected ? { infected: true } : {}), ...(blocked ? { blocked: true } : {}) };
    }
    if (explored.has(id)) {
      return { id, q: f.q, r: f.r, terrain: f.terrain, visibility: "explored", ownerId: "unknown", control: null, stage: "unknown", road: null, buildings: null, camp: null };
    }
    return { id, q: f.q, r: f.r, terrain: "unknown", visibility: "unexplored", ownerId: "unknown", control: null, stage: "unknown", road: null, buildings: null, camp: null };
  });

  const forces: ForceView[] = Object.values(state.forces)
    .filter((f) => isHost || f.ownerId === viewer || visible.has(f.fieldId))
    .map((f) => {
      const own = isHost || f.ownerId === viewer;
      return {
        id: f.id,
        ownerId: f.ownerId,
        kind: f.kind ?? "army",
        name: own ? f.name : null,
        fieldId: f.fieldId,
        shape: forceShape(f.soldiers),
        characters: own ? f.soldiers.filter((s) => s.kind === "character").length : null,
        units: own ? f.soldiers.filter((s) => s.kind === "unit").length : null,
        plannedPath: own ? [...f.plannedPath] : null,
        movesThisRound: own ? f.movesThisRound : null,
        freeMoves: own ? (f.freeMoves ?? 0) : null,
        soldiers: own ? structuredClone(f.soldiers) : null,
        points: own ? forcePoints(f, false) : null,
        supply: own ? structuredClone(f.supply) : null,
        supplyCost: own ? Object.fromEntries(Object.keys(mode.units.supply.goods).map((g) => [g, supplyCost(state, mode, f, g)])) : null,
        ships: own ? (f.ships ?? 0) : null,
        cargo: own ? (f.cargo ?? 0) : null,
        supplied: own && mode.units.foodShips ? isSupplied(state, mode, f.ownerId, f.fieldId) : null,
        foodNeed: own && mode.units.foodShips ? forceFoodNeed(mode, f) : null,
        merging: own ? forceIsMerging(state, f.id) : null,
      };
    });

  const claimedBy = (pid: PlayerId) => state.fieldOrder.filter((id) => state.fields[id]!.ownerId === pid).length;
  const players: PublicPlayer[] = Object.values(state.players).map((p) => ({
    id: p.id,
    name: p.name,
    factionId: p.factionId,
    color: p.color,
    ready: p.ready,
    eliminated: p.eliminated,
    claimed: isHost || p.id === viewer ? claimedBy(p.id) : null,
    resources: isHost || p.id === viewer ? { ...p.resources } : null,
    population: (isHost || p.id === viewer) && hasResource(mode, "population") ? (({ total, cap }) => ({ total, cap }))(economyOf(state, mode, p.id).population) : null,
    researchDone: isHost || p.id === viewer ? p.research.done.length : null,
    team: state.settings.teams ? p.team : null,
    score: isHost || state.phase === "ended" ? score(state, mode, p.id) : null,
  }));

  const log = state.log.filter((e) => isHost || e.visibleTo === "all" || e.visibleTo.includes(viewer));
  const mine = isHost ? null : state.players[viewer];
  const me: MeView | null = mine
    ? {
        ...structuredClone(mine),
        economy: economyOf(state, mode, viewer),
        capitalLevel: capitalOf(state, viewer)?.inst.level ?? null,
        recruitments: structuredClone(state.recruitments.filter((r) => r.playerId === viewer)),
        merges: structuredClone(state.merges.filter((m) => m.playerId === viewer)),
        merchants: structuredClone(state.merchants.filter((o) => o.playerId === viewer)),
        recruitSites: recruitmentSites(state, mode, viewer),
        unitLimits: unitLimits(state, mode, viewer),
        edictOptions: [
          ...Object.keys(mode.edicts.interventions).map((id) => ["intervention", id] as const),
          ...Object.entries(mode.edicts.rituals).filter(([, r]) => r.faction === mine.factionId).map(([id]) => ["ritual", id] as const),
        ].map(([kind, id]) => {
          const until = mine.edicts.cooldowns[id] ?? 0;
          return { id, kind, cost: edictCost(state, mode, viewer, id), blocker: edictBlocker(state, mode, viewer, id), readyRound: until > state.round ? until : null };
        }),
        mods: realmMods(state, mode, viewer),
        abilities: abilitiesOf(state, mode, viewer),
        bonuses: allEffects(state, mode, viewer),
        missionOffers: state.missions.offers[viewer] && !state.missions.chosen[viewer] ? [...state.missions.offers[viewer]!] : null,
        operations: structuredClone((state.operations ?? []).filter((o) => o.playerId === viewer)),
        morale: mode.rules.morale ? realmMorale(state, mode, viewer) : null,
        ...(mode.rules.morale ? { moraleRecord: state.players[viewer]!.moraleRecord ?? 0 } : {}),
        shipCapacity: mode.units.foodShips ? shipCapacity(state, mode, viewer) : null,
        shipyards: mode.units.foodShips
          ? state.fieldOrder.filter((id) => state.fields[id]!.ownerId === viewer && fieldEffects(mode, state.fields[id]!).some((e) => e.shipyard === true)).map((id) => ({ fieldId: id, cost: shipCost(state, mode, id, 1) }))
          : [],
        shipOrders: structuredClone((state.shipOrders ?? []).filter((o) => o.playerId === viewer)),
      }
    : null;

  const involves = (parties: string[]) => isHost || parties.includes(viewer);
  const diplomacy = {
    offers: structuredClone(state.diplomacy.offers.filter((o) => isHost || o.from === viewer || (o.to === viewer && o.arrivesRound <= state.round))),
    treaties: structuredClone(state.diplomacy.treaties.filter((t) => involves(t.parties))),
    shipments: structuredClone(state.diplomacy.shipments.filter((x) => involves([x.from, x.to]))),
    negotiations: structuredClone(state.diplomacy.negotiations.filter((n) => involves(n.parties))),
    // Onlookers learn of an embassy only while they see its field.
    embassies: structuredClone(state.diplomacy.embassies.filter((e) => involves([e.ownerId, e.hostId]) || visible.has(e.fieldId))),
  };
  const quests = structuredClone(
    state.quests.filter((q) => isHost || (q.showFromRound <= state.round && (q.visibleTo === "all" || q.visibleTo.includes(viewer) || q.participants.includes(viewer)))),
  );
  const messages = structuredClone(
    state.messages.filter((m) =>
      m.channel === "proclamation" ? true : isHost ? m.to === "host" || m.from === "host" : m.from === viewer || m.to === viewer,
    ),
  );
  const appointments = structuredClone(state.appointments.filter((a) => isHost || a.createdBy === viewer || a.invitees.includes(viewer)));

  const battles: BattleView[] = [];
  for (const b of state.battles) {
    const playerIds = b.sides.flatMap((x) => (x.playerId === "neutral" ? [] : [x.playerId]));
    const full = isHost || playerIds.includes(viewer);
    if (!full && !(state.settings.visibleBattles || visible.has(b.fieldId))) continue;
    if (!full) {
      battles.push({ id: b.id, fieldId: b.fieldId, playerIds, limited: true, sides: null, rosters: null, info: null, reports: null, result: null, fates: null, choice: null, choiceNeeded: false, status: b.status, neutralPoints: null, neutralKind: b.neutral?.kind ?? null });
      continue;
    }
    const rosters: BattleView["rosters"] = {};
    for (const side of b.sides) for (const id of side.forceIds) {
      const f = state.forces[id];
      if (f) rosters[id] = { name: f.name, ownerId: f.ownerId, soldiers: structuredClone(f.soldiers.filter((x) => !x.unavailableRounds)) };
    }
    battles.push({
      id: b.id,
      fieldId: b.fieldId,
      playerIds,
      limited: false,
      sides: b.sides.map((x) => ({ playerId: x.playerId, role: x.role, forceIds: [...x.forceIds], points: x.points, retreated: !!x.retreated })),
      rosters,
      info: battleInfo(state, mode, b),
      reports: structuredClone(b.reports),
      result: b.result ? structuredClone(b.result) : null,
      fates: structuredClone(b.fates),
      choice: b.choice ?? null,
      choiceNeeded: b.status === "decided" && choiceNeeded(state, b) && !b.choice,
      status: b.status,
      neutralPoints: b.neutralPoints ?? null,
      neutralKind: b.neutral?.kind ?? null,
    });
  }

  return {
    round: state.round,
    phase: state.phase,
    season: seasonOf(state.round, mode).id,
    weather: { ...state.weather },
    isHost,
    me,
    players,
    fields,
    routes: (state.routes ?? []).filter(([a, b]) => all || (explored.has(a) && explored.has(b))).map(([a, b]) => [a, b] as [FieldId, FieldId]),
    forces,
    log,
    mapKey: state.settings.mapKey,
    market: { prices: { ...state.market }, start: startPrices(mode) },
    battles,
    diplomacy,
    quests,
    messages,
    appointments,
    winners: [...state.winners],
    bans: structuredClone(state.bans.filter((b) => isHost || b.by === viewer || b.target === viewer)),
    missions: isHost ? structuredClone(state.missions) : null,
    approvals: approvalViews(state, viewer),
    priceList: state.priceList ? structuredClone(state.priceList) : null,
    pendingPriceList: !!state.pendingPriceList,
    neutrals: {
      bases: (state.neutrals?.bases ?? []).filter((b) => visible.has(b.fieldId)).map((b) => ({ id: b.id, fieldId: b.fieldId })),
      armies: (state.neutrals?.armies ?? []).filter((a) => visible.has(a.fieldId)).map((a) => ({ id: a.id, fieldId: a.fieldId, points: a.points })),
    },
  };
}
