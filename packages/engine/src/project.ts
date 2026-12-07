import type { ModeData } from "@warforge/modes";
import { capitalOf, economyOf, type Economy } from "./economy.js";
import { migrateState, startPrices } from "./migrate.js";
import { seasonOf } from "./season.js";
import type { BuildingInstance, FieldId, FieldState, ForceState, GameEvent, GameState, PlayerId, PlayerState } from "./types.js";
import { isBuilt, visibleFieldIds } from "./vision.js";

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
  stage: FieldStage | "unknown";
  road: boolean | null;
  /** Own fields (and the host) get full details; others only finished buildings: type, level, extensions. */
  buildings: BuildingView[] | null;
  camp: boolean | null;
}

export type BuildingView = Pick<BuildingInstance, "typeId" | "level" | "extensions"> & Partial<Pick<BuildingInstance, "id" | "roundsLeft" | "pendingExtensions" | "off">>;

/** The viewer's own player data plus their economy. */
export type MeView = PlayerState & { economy: Economy; capitalLevel: string | null };

export interface ForceView {
  id: string;
  ownerId: PlayerId;
  name: string | null;
  fieldId: FieldId;
  shape: "circle" | "triangle" | "square";
  characters: number | null;
  units: number | null;
  plannedPath: FieldId[] | null;
  movesThisRound: number | null;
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
  forces: ForceView[];
  log: GameEvent[];
  mapKey: string;
  /** World-market prices (current and start) of tradable resources. */
  market: { prices: Record<string, number>; start: Record<string, number> };
}

export function fieldStage(field: FieldState, mode: ModeData): FieldStage {
  if (!field.ownerId) return "natural";
  if (!isBuilt(field)) return "claimed";
  const t = mode.terrain[field.terrain];
  const slotted = field.buildings.filter((b) => b.typeId !== "settlement" && b.typeId !== "capital" && !b.roundsLeft);
  const slots = (t?.slots ?? 0) + (t?.bonusSlots ?? 0);
  if (slots > 0 && slotted.length >= slots && slotted.every((b) => b.extensions.length >= 2)) return "full";
  return "built";
}

export function forceShape(f: Pick<ForceState, "characters" | "units">): ForceView["shape"] {
  if (f.characters > 0 && f.units > 0) return "square";
  if (f.characters === 0 && f.units > 1) return "triangle";
  return "circle";
}

export function projectFor(input: GameState, mode: ModeData, viewer: PlayerId | "host"): PlayerView {
  const state = migrateState(input, mode);
  const isHost = viewer === "host";
  const visible = isHost ? new Set(state.fieldOrder) : visibleFieldIds(state, mode, viewer);
  const explored = isHost ? visible : new Set(state.players[viewer]?.explored ?? []);

  const fields: FieldView[] = state.fieldOrder.map((id) => {
    const f = state.fields[id]!;
    if (visible.has(id)) {
      const control = f.ownerId ? (isHost || f.ownerId === viewer ? 100 : -100) : isHost ? null : (f.controlBy[viewer] ?? 0);
      const full = isHost || f.ownerId === viewer;
      const buildings: BuildingView[] = full
        ? structuredClone(f.buildings)
        : f.buildings.filter((b) => !b.roundsLeft).map((b) => ({ typeId: b.typeId, ...(b.level ? { level: b.level } : {}), extensions: [...b.extensions] }));
      return { id, q: f.q, r: f.r, terrain: f.terrain, visibility: "visible", ownerId: f.ownerId, control, stage: fieldStage(f, mode), road: f.road, buildings, camp: f.camp };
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
        name: own ? f.name : null,
        fieldId: f.fieldId,
        shape: forceShape(f),
        characters: own ? f.characters : null,
        units: own ? f.units : null,
        plannedPath: own ? [...f.plannedPath] : null,
        movesThisRound: own ? f.movesThisRound : null,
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
    population: isHost || p.id === viewer ? (({ total, cap }) => ({ total, cap }))(economyOf(state, mode, p.id).population) : null,
    researchDone: isHost || p.id === viewer ? p.research.done.length : null,
  }));

  const log = state.log.filter((e) => isHost || e.visibleTo === "all" || e.visibleTo.includes(viewer));
  const mine = isHost ? null : state.players[viewer];
  const me: MeView | null = mine ? { ...structuredClone(mine), economy: economyOf(state, mode, viewer), capitalLevel: capitalOf(state, viewer)?.inst.level ?? null } : null;

  return {
    round: state.round,
    phase: state.phase,
    season: seasonOf(state.round, mode).id,
    weather: { ...state.weather },
    isHost,
    me,
    players,
    fields,
    forces,
    log,
    mapKey: state.settings.mapKey,
    market: { prices: { ...state.market }, start: startPrices(mode) },
  };
}
