import type { z } from "zod";
import type { BattleSchema, BuildingSchema, FactionSchema, MerchantsSchema, ResearchNodeSchema, ResearchTierSchema, MapgenSchema, ModeMetaSchema, ResourceSchema, RulesSchema, SeasonSchema, TerrainSchema, UnitsSchema, WeatherSchema } from "./schemas.js";
import type { LocalizedText } from "./text.js";

export type ModeMeta = z.infer<typeof ModeMetaSchema>;
export type RulesDef = z.infer<typeof RulesSchema>;
export type TerrainDef = z.infer<typeof TerrainSchema>;
export type MapgenDef = z.infer<typeof MapgenSchema>;
export type ResourceDef = z.infer<typeof ResourceSchema>;
export type FactionDef = z.infer<typeof FactionSchema>;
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

/** Shape version of ModeData. Campaign snapshots of an older format are refreshed from the mode files. */
export const MODE_DATA_FORMAT = 3;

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
  /** Strict schemas for these arrive in stage 4. */
  edicts: unknown;
  abilities: unknown;
  events: unknown;
}

export interface ModeError {
  file: string;
  line?: number;
  path: string;
  message: string;
}

export type ModeLoadResult = { ok: true; mode: ModeData } | { ok: false; errors: ModeError[] };
