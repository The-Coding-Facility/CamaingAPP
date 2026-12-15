import type { z } from "zod";
import type { FactionTypeSchema, AbilitySchema, BattleSchema, BuildingSchema, DiplomacySchema, EdictsSchema, EventsSchema, ModsSchema, RealmEffectSchema, FactionSchema, MerchantsSchema, ResearchNodeSchema, ResearchTierSchema, MapgenSchema, ModeMetaSchema, MissionSchema, OperationSchema, ResourceSchema, RulesSchema, SeasonSchema, TerrainSchema, UnitsSchema, WeatherSchema } from "./schemas.js";
import type { LocalizedText } from "./text.js";

export type ModeMeta = z.infer<typeof ModeMetaSchema>;
export type RulesDef = z.infer<typeof RulesSchema>;
export type TerrainDef = z.infer<typeof TerrainSchema>;
export type MapgenDef = z.infer<typeof MapgenSchema>;
export type ResourceDef = z.infer<typeof ResourceSchema>;
export type FactionDef = z.infer<typeof FactionSchema>;
export type FactionTypeDef = z.infer<typeof FactionTypeSchema>;
export type SeasonDef = z.infer<typeof SeasonSchema>;
export type WeatherDef = z.infer<typeof WeatherSchema>;
export type UnitsDef = z.infer<typeof UnitsSchema>;
export type BuildingDef = z.infer<typeof BuildingSchema>;
export type ExtensionDef = BuildingDef["extensions"][string];
export type CapitalLevelDef = NonNullable<BuildingDef["levels"]>[string];
export type EffectDef = BuildingDef["effect"];
export type ResearchTierDef = z.infer<typeof ResearchTierSchema>;
export type ResearchNodeDef = z.infer<typeof ResearchNodeSchema>;
export type BattleDef = z.infer<typeof BattleSchema>;
export type MerchantsDef = z.infer<typeof MerchantsSchema>;
export type SupplyGoodDef = UnitsDef["supply"]["goods"][string];
/** What an edict, ritual, event or catastrophe does. */
export type RealmEffectDef = z.infer<typeof RealmEffectSchema>;
export type Mods = Required<z.infer<typeof ModsSchema>>;
export type EdictsDef = z.infer<typeof EdictsSchema>;
export type EdictDef = EdictsDef["interventions"][string] & { faction?: string };
export type DecreeDef = EdictsDef["decrees"][string];
export type EventsDef = z.infer<typeof EventsSchema>;
export type DiplomacyDef = z.infer<typeof DiplomacySchema>;
export type TreatyKind = keyof DiplomacyDef["treaties"];
export type TreatyDef = DiplomacyDef["treaties"][TreatyKind];
export type AbilityDef = z.infer<typeof AbilitySchema>;
export type MissionDef = z.infer<typeof MissionSchema>;
export type OperationDef = z.infer<typeof OperationSchema>;

/** Shape version of ModeData. Campaign snapshots of an older format are refreshed from the mode files. */
export const MODE_DATA_FORMAT = 8;

/** True when a stored mode snapshot can be used by this app version. */
export const isCurrentModeFormat = (data: { format?: unknown }): boolean => data.format === MODE_DATA_FORMAT;

export interface ModeData {
  format: number;
  meta: ModeMeta;
  rules: RulesDef;
  terrain: Record<string, TerrainDef>;
  mapgen: MapgenDef;
  resources: Record<string, ResourceDef>;
  factions: Record<string, FactionDef>;
  seasons: SeasonDef[];
  weather: Record<string, WeatherDef>;
  units: UnitsDef;
  labels: Record<string, LocalizedText>;
  buildings: Record<string, BuildingDef>;
  research: Record<string, ResearchTierDef>;
  battle: BattleDef;
  merchants: MerchantsDef;
  edicts: EdictsDef;
  events: EventsDef;
  diplomacy: DiplomacyDef;
  /** Abilities unlocked by research (abilities.yaml); their effects live in the engine. */
  abilities: Record<string, AbilityDef>;
  /** Start missions (missions.yaml). */
  missions: Record<string, MissionDef>;
  /** 0.10.0: operations on own fields (empty for Crowns and Blades). */
  operations: Record<string, OperationDef>;
  /** 0.12.0: faction types for factions created in the wizard (faction-types.yaml; Burning Worlds). */
  factionTypes?: Record<string, FactionTypeDef>;
}

export interface ModeError {
  file: string;
  line?: number;
  path: string;
  message: string;
}

export type ModeLoadResult = { ok: true; mode: ModeData } | { ok: false; errors: ModeError[] };
