import type { z } from "zod";
import type { FactionSchema, MapgenSchema, ModeMetaSchema, ResourceSchema, RulesSchema, SeasonSchema, TerrainSchema, UnitsSchema, WeatherSchema } from "./schemas.js";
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

export interface ModeData {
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
  /** Strict schemas for these arrive in stages 2–4. */
  buildings: unknown;
  research: unknown;
  battle: unknown;
  merchants: unknown;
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
