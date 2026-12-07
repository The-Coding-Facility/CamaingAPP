import { z } from "zod";

export const LocalizedTextSchema = z.object({ en: z.string().min(1), de: z.string().min(1) }).strict();

const nonNeg = z.number().min(0);

export const ModeMetaSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    name: LocalizedTextSchema,
    version: z.string(),
    defaultTheme: z.enum(["fantasy", "scifi"]),
    wip: z.boolean(),
    features: z.array(z.string()),
  })
  .strict();

export const RulesSchema = z
  .object({
    ap: z.object({ perRound: z.number().int().min(1), max: z.number().int().min(1) }).strict(),
    move: z
      .object({
        roadFollowUpCost: nonNeg,
        summerMultiplierFromMove: nonNeg,
        winterFirstMoveCost: nonNeg,
        slowTerrainSurcharge: nonNeg,
      })
      .strict(),
    control: z.object({ perRound: z.number().int().min(1).max(100), claimAt: z.number().int().min(1).max(100) }).strict(),
    claim: z.object({ prestige: nonNeg, ap: nonNeg }).strict(),
    prestige: z.object({ perClaimedFields: z.number().int().min(1), gain: nonNeg }).strict(),
    seasons: z.object({ roundsPerSeason: z.number().int().min(1) }).strict(),
    vision: z.object({ unit: nonNeg, army: nonNeg, claimed: nonNeg, built: nonNeg, watchtower: nonNeg }).strict(),
    startingGold: nonNeg,
    startForces: z.array(z.object({ name: LocalizedTextSchema, characters: z.number().int().min(0), units: z.number().int().min(0) }).strict()),
  })
  .strict();

export const TerrainSchema = z
  .object({
    name: LocalizedTextSchema,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    slots: z.number().int().min(0),
    bonusSlots: z.number().int().min(0),
    passable: z.boolean(),
    claimable: z.boolean(),
    slowIfNotOwned: z.boolean(),
    tacticalAdvantage: z.object({ attacker: z.number().int(), defender: z.number().int() }).strict(),
    buildTimeDelta: z.number().int(),
    buildTimeMultiplier: z.number().min(0),
    effects: z.array(z.string()),
    seasonTransform: z.record(z.string(), z.string()).optional(),
    revertsTo: z.string().optional(),
    destroyBuildingsOnRevert: z.boolean().optional(),
    spawn: z
      .object({
        allowStart: z.boolean(),
        requiresAdjacent: z.object({ terrain: z.string(), min: z.number().int().min(1) }).strict().optional(),
      })
      .strict(),
  })
  .strict();

const WEIGHT_KEYS = ["plains", "forest", "jungle", "swamp", "desert", "quicksand", "mountains", "high_mountains", "ruins"] as const;
const weight = z.number().int().min(0).max(31);

export const MapgenSchema = z
  .object({
    defaults: z
      .object({
        hexCount: z.number().int().min(2).max(1000),
        rivers: z.number().int().min(0).max(15),
        ruins: z.boolean(),
        camps: z.boolean(),
        weights: z.object(Object.fromEntries(WEIGHT_KEYS.map((k) => [k, weight])) as Record<(typeof WEIGHT_KEYS)[number], typeof weight>).strict(),
      })
      .strict(),
    limits: z.object({ hexCount: z.tuple([z.number().int(), z.number().int()]) }).strict(),
    river: z.object({ minLength: z.number().int().min(1), minFords: z.number().int().min(0) }).strict(),
    wizard: z.array(z.string()),
  })
  .strict();

export const ResourceSchema = z
  .object({
    name: LocalizedTextSchema,
    start: nonNeg,
    max: nonNeg.nullable(),
    market: z.object({ start: nonNeg, min: nonNeg, max: nonNeg }).strict().nullable(),
    saleOnly: z.boolean(),
  })
  .strict();

export const FactionSchema = z
  .object({
    name: LocalizedTextSchema,
    resource: LocalizedTextSchema,
    traits: z.array(z.object({ id: z.string(), text: LocalizedTextSchema }).strict()),
  })
  .strict();

export const SeasonSchema = z
  .object({ id: z.enum(["spring", "summer", "autumn", "winter"]), name: LocalizedTextSchema, effects: LocalizedTextSchema })
  .strict();

export const WeatherSchema = z
  .object({
    name: LocalizedTextSchema,
    chance: z.number().min(0).max(100),
    map: LocalizedTextSchema.nullable(),
    battle: LocalizedTextSchema.nullable(),
    moveMultiplier: z.number().min(0),
  })
  .strict();

export const UnitsSchema = z
  .object({ types: z.record(z.string(), z.object({ name: LocalizedTextSchema, shape: z.string().optional() }).strict()) })
  .strict();

/** Files whose strict schema arrives in later stages: any YAML value is accepted for now. */
const Later = z.unknown();

export const FILE_SCHEMAS = {
  mode: ModeMetaSchema,
  rules: RulesSchema,
  terrain: z.record(z.string(), TerrainSchema),
  mapgen: MapgenSchema,
  resources: z.record(z.string(), ResourceSchema),
  buildings: Later,
  research: Later,
  factions: z.record(z.string(), FactionSchema),
  seasons: z.array(SeasonSchema).length(4),
  weather: z.record(z.string(), WeatherSchema),
  battle: Later,
  merchants: Later,
  edicts: Later,
  abilities: Later,
  events: Later,
  units: UnitsSchema,
  labels: z.record(z.string(), LocalizedTextSchema),
} as const;
