import { decodeMapKey, encodeMapKey, MAP_KEY_PATTERN, TERRAIN_WEIGHT_KEYS, type MapParams } from "@warforge/engine";
import type { CampaignSettings, CreatedFaction, ModeSummary, PriceList } from "@warforge/shared";
import type { CreateCampaignInput, LocalPlayerInput } from "../../backend/types.js";
import { PLAYER_COLORS } from "../../state/colors.js";

export type StepId = "details" | "rules" | "mapKey" | "labels" | "map" | "factionConfig" | "factionCreator" | "priceList" | "players";

export interface MapState {
  hexCount: number;
  rivers: number;
  ruins: boolean;
  camps: boolean;
  /** By the mode's weight keys (their order is the map key's slot order). */
  weights: Record<string, number>;
  /** 0.12.0: 0 = the standard map, 1–3 = the mode's map variants; the variant's share of open land in %. */
  variant: number;
  openPct: number;
}

export type Toggles = Pick<CampaignSettings, "fogOfWar" | "randomEvents" | "visibleBattles" | "randomSpawn" | "teams" | "advancedDiplomacy" | "allowDuplicateFactions" | "lockManualDice" | "inactiveHost">;

export interface WizardState extends Toggles {
  /** 0.12.0: the host (or a deputy) approves recruits and soldier upgrades. */
  purchaseApproval: boolean;
  /** 0.12.0: neutral armies and bases, with the chance per round that a base sends out an army. */
  neutrals: { enabled: boolean; chancePct: number };
  /** 0.12.0 (modes with faction types): a new configuration or one loaded from a file, and the created factions. */
  factionSetup: "new" | "load";
  factionFile: string | null;
  factions: CreatedFaction[];
  name: string;
  modeId: string;
  playerCount: number;
  apPerRound: number;
  maxAp: number;
  startingGold: number;
  merchantThreshold: number;
  victory: CampaignSettings["victory"];
  dominationPct: number;
  roundLimit: number;
  campaignTheme: CampaignSettings["campaignTheme"];
  startVariant: CampaignSettings["startVariant"];
  mapKey: string;
  labels: Record<string, string>;
  map: MapState;
  players: LocalPlayerInput[];
  /** Test mode: players take turns on the device (with optional PINs) instead of switching freely. */
  passAndPlay: boolean;
  /** Start missions: on/off, the missions NOT offered (all others are), how many each player chooses from. */
  startMissions: { enabled: boolean; left: string[]; choices: number };
  /** 0.12.0: the price list — none, standard or own columns (with/without faction column and keyword section). */
  priceListKind: "none" | "standard" | "custom";
  priceListFactions: boolean;
  priceListKeywords: boolean;
  priceList: PriceList | null;
}

/** An error to show: an i18n key plus its parameters. */
export interface FieldError {
  key: string;
  params?: Record<string, number | string>;
}

export function stepsFor(local: boolean, mode?: ModeSummary): StepId[] {
  // 0.12.0: modes with faction types (Burning Worlds) configure their factions between the map and the price list.
  const factions: StepId[] = (mode?.factionTypes?.length ?? 0) > 0 ? ["factionConfig", "factionCreator"] : [];
  return ["details", "rules", "mapKey", "labels", "map", ...factions, "priceList", ...(local ? (["players"] as StepId[]) : [])];
}

/** Players with a faction they can have: one no longer on offer (after factions were created) gets the next one. */
export function effectivePlayers(s: WizardState, mode?: ModeSummary): WizardState["players"] {
  const ids = factionChoices(s, mode).map((f) => f.id);
  if (ids.length === 0) return s.players;
  return s.players.map((p, i) => (ids.includes(p.factionId) ? p : { ...p, factionId: ids[i % ids.length]! }));
}

/** The factions players choose from: the created ones (faction_1 …) or the mode's. */
export function factionChoices(s: WizardState, mode?: ModeSummary): { id: string; name: ModeSummary["name"] }[] {
  if (s.factions.length > 0) return s.factions.map((f, i) => ({ id: `faction_${i + 1}`, name: { en: f.name.trim() || `#${i + 1}`, de: f.name.trim() || `#${i + 1}` } }));
  return mode?.factions ?? [];
}

/** The mode's terrain weight keys in map-key order (Crowns and Blades without a summary). */
export function weightKeysOf(mode?: ModeSummary): string[] {
  const keys = Object.keys(mode?.mapgenDefaults?.weights ?? {});
  return keys.length > 0 ? keys : [...TERRAIN_WEIGHT_KEYS];
}

function mapFromMode(mode?: ModeSummary): MapState {
  const d = mode?.mapgenDefaults;
  const weights = Object.fromEntries(weightKeysOf(mode).map((k) => [k, d?.weights?.[k] ?? 0]));
  return { hexCount: d?.hexCount ?? 50, rivers: d?.rivers ?? 2, ruins: d?.ruins ?? true, camps: d?.camps ?? false, weights, variant: 0, openPct: mode?.mapVariants?.[0]?.openPct ?? 70 };
}

function defaultPlayers(mode?: ModeSummary): LocalPlayerInput[] {
  const factions = mode?.factions ?? [];
  return [0, 1].map((i) => ({ name: "", factionId: factions[i]?.id ?? "", color: PLAYER_COLORS[i]! }));
}

export function initialState(mode?: ModeSummary): WizardState {
  return {
    name: "",
    modeId: mode?.id ?? "",
    playerCount: 4,
    apPerRound: mode?.defaults.apPerRound ?? 3,
    maxAp: mode?.defaults.maxAp ?? 6,
    startingGold: mode?.defaults.startingGold ?? 500,
    merchantThreshold: mode?.defaults.merchantThreshold ?? 800,
    victory: "annihilation",
    dominationPct: 60,
    roundLimit: 36,
    campaignTheme: "player",
    startVariant: "castle",
    fogOfWar: true,
    randomEvents: false,
    visibleBattles: true,
    randomSpawn: false,
    teams: false,
    advancedDiplomacy: false,
    allowDuplicateFactions: false,
    lockManualDice: false,
    inactiveHost: false,
    purchaseApproval: false,
    neutrals: { enabled: false, chancePct: 25 }, // TEMPORARY default chance
    factionSetup: "new",
    factionFile: null,
    factions: [],
    mapKey: "",
    labels: {},
    map: mapFromMode(mode),
    players: defaultPlayers(mode),
    passAndPlay: false,
    startMissions: { enabled: false, left: [], choices: 3 },
    priceListKind: "none",
    priceListFactions: true,
    priceListKeywords: true,
    priceList: null,
  };
}

/** Switching the mode resets everything that comes from the mode. */
export function withMode(s: WizardState, mode: ModeSummary): WizardState {
  const fresh = initialState(mode);
  return { ...fresh, name: s.name };
}

/** The map parameters a valid key stands for, or null (empty or invalid key). */
export function keyParams(mapKey: string, mode?: ModeSummary): MapParams | null {
  const k = mapKey.trim().toUpperCase();
  if (!k || !MAP_KEY_PATTERN.test(k)) return null;
  try {
    return decodeMapKey(k, weightKeysOf(mode));
  } catch {
    return null;
  }
}

const int = (v: number, min: number, max: number): FieldError | null => (Number.isInteger(v) && v >= min && v <= max ? null : { key: "wizard.rangeError", params: { min, max } });

export function validateStep(step: StepId, s: WizardState, mode: ModeSummary | undefined, local: boolean): Record<string, FieldError> {
  const e: Record<string, FieldError | null> = {};
  if (step === "details") {
    const n = s.name.trim().length;
    e.name = n >= 3 && n <= 60 ? null : { key: "wizard.nameHint" };
    e.modeId = mode ? null : { key: "wizard.mode" };
  }
  if (step === "priceList") e.priceList = s.priceListKind !== "none" && !s.priceList ? { key: "priceList.missing" } : null;
  if (step === "rules") {
    if (!local) e.playerCount = int(s.playerCount, 1, 25);
    e.apPerRound = int(s.apPerRound, 1, 10);
    e.maxAp = int(s.maxAp, 1, 30) ?? (s.maxAp < s.apPerRound ? { key: "wizard.maxApError" } : null);
    e.startingGold = int(s.startingGold, 0, 1_000_000);
    e.merchantThreshold = int(s.merchantThreshold, 0, 1_000_000);
    if (s.victory === "domination") e.dominationPct = int(s.dominationPct, 10, 100);
    if (s.victory === "roundLimit") e.roundLimit = int(s.roundLimit, 1, 500);
    if (s.startMissions.enabled) {
      e.missionChoices = int(s.startMissions.choices, 2, 4);
      const all = mode?.missions ?? [];
      e.missions = all.length > 0 && all.every((m) => s.startMissions.left.includes(m.id)) ? { key: "wizard.missionsNone" } : null;
    }
  }
  if (step === "mapKey") {
    e.mapKey = s.mapKey.trim() === "" || keyParams(s.mapKey) ? null : { key: "wizard.mapKeyError" };
  }
  if (step === "labels") {
    for (const [k, v] of Object.entries(s.labels)) e[`label.${k}`] = v.length <= 40 ? null : { key: "wizard.rangeError", params: { min: 0, max: 40 } };
  }
  if (step === "factionConfig") e.factionFile = s.factionSetup === "load" && !s.factionFile ? { key: "factions.loadMissing" } : null;
  if (step === "factionCreator") {
    e.factionCount = s.factions.length <= 12 ? null : { key: "factions.tooMany" };
    e.factionNames = s.factions.every((f) => f.name.trim()) ? null : { key: "factions.nameMissing" };
    e.factionSame = new Set(s.factions.map((f) => f.name.trim().toLowerCase())).size === s.factions.length ? null : { key: "factions.sameName" };
  }
  if (step === "map" && s.neutrals.enabled) e.neutralChance = int(s.neutrals.chancePct, 0, 100);
  if (step === "map" && !keyParams(s.mapKey, mode)) {
    const [min, max] = mode?.mapgenLimits.hexCount ?? [2, 1000];
    e.hexCount = int(s.map.hexCount, min, max);
    if (s.map.variant > 0) e.openPct = int(s.map.openPct, 0, 100) ?? (s.map.openPct % 5 === 0 ? null : { key: "wizard.rangeError", params: { min: 0, max: 100 } });
    else {
      e.rivers = int(s.map.rivers, 0, 15);
      for (const k of weightKeysOf(mode)) e[`w.${k}`] = int(s.map.weights[k] ?? 0, 0, 31);
    }
  }
  if (step === "players") {
    const ps = effectivePlayers(s, mode);
    e.count = ps.length >= 2 && ps.length <= 8 ? null : { key: "wizard.playersHint" };
    e.names = ps.every((p) => p.name.trim()) ? null : { key: "wizard.nameRequired" };
    e.factions = s.allowDuplicateFactions || new Set(ps.map((p) => p.factionId)).size === ps.length ? null : { key: "wizard.duplicateFaction" };
    e.colors = new Set(ps.map((p) => p.color)).size === ps.length ? null : { key: "wizard.duplicateColor" };
    e.pins = !s.passAndPlay || ps.every((p) => !p.pin || /^\d{4}$/.test(p.pin)) ? null : { key: "wizard.pinError" };
  }
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, FieldError>;
}

/** Builds what the backend needs. A new map key is drawn from the map step with a fresh random seed. */
/** The missions offered: [] means "all of them" (also for missions added to the mode later). */
function offeredMissions(s: WizardState, mode?: ModeSummary): string[] {
  if (s.startMissions.left.length === 0) return [];
  return (mode?.missions ?? []).map((m) => m.id).filter((id) => !s.startMissions.left.includes(id));
}

export function buildInput(s: WizardState, local: boolean, seed: number, mode?: ModeSummary): CreateCampaignInput {
  const key = s.mapKey.trim().toUpperCase();
  const mapKey = keyParams(key) ? key : encodeMapKey({ seed, ...s.map }, weightKeysOf(mode));
  const labels = Object.fromEntries(Object.entries(s.labels).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
  const settings: CampaignSettings = {
    playerCount: local ? s.players.length : s.playerCount,
    apPerRound: s.apPerRound,
    maxAp: s.maxAp,
    startingGold: s.startingGold,
    fogOfWar: s.fogOfWar,
    randomEvents: s.randomEvents,
    visibleBattles: s.visibleBattles,
    randomSpawn: s.randomSpawn,
    teams: s.teams,
    advancedDiplomacy: s.advancedDiplomacy,
    allowDuplicateFactions: s.allowDuplicateFactions,
    lockManualDice: s.lockManualDice,
    merchantThreshold: s.merchantThreshold,
    campaignTheme: s.campaignTheme,
    startVariant: s.startVariant,
    victory: s.victory,
    dominationPct: s.dominationPct,
    roundLimit: s.roundLimit,
    inactiveHost: s.inactiveHost,
    ...(s.purchaseApproval ? { purchaseApproval: { enabled: true, deputy: null } } : {}),
    ...(s.neutrals.enabled ? { neutrals: { enabled: true, chancePct: s.neutrals.chancePct } } : {}),
    mapKey,
    labels,
    ...(s.startMissions.enabled ? { startMissions: { enabled: true, offered: offeredMissions(s, mode), choices: s.startMissions.choices } } : {}),
    ...(s.priceListKind !== "none" && s.priceList ? { priceList: s.priceList } : {}),
    ...(s.factions.length > 0 ? { factionConfig: { factions: s.factions.map((f) => ({ name: f.name.trim(), typeId: f.typeId })) } } : {}),
  };
  return {
    name: s.name.trim(),
    modeId: s.modeId,
    settings,
    ...(local
      ? {
          localPlayers: effectivePlayers(s, mode).map(({ pin, ...p }) => ({ ...p, name: p.name.trim(), ...(s.passAndPlay && pin ? { pin } : {}) })),
          ...(s.passAndPlay ? { passAndPlay: true } : {}),
        }
      : {}),
  };
}
