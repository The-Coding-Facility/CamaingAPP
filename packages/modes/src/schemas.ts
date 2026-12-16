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
    /** 0.11.0: place in the mode lists (lower first; the first is the wizard's default). */
    order: z.number().int().default(100),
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
    // borderPerRound (0.8.0): control an unclaimed field gains per round for each realm whose land it borders.
    control: z.object({ perRound: z.number().int().min(1).max(100), borderPerRound: z.number().int().min(0).max(100).default(25), claimAt: z.number().int().min(1).max(100) }).strict(),
    claim: z.object({ prestige: nonNeg, ap: nonNeg }).strict(),
    prestige: z.object({ perClaimedFields: z.number().int().min(1), gain: nonNeg }).strict(),
    victory: z
      .object({
        score: z.object({ field: nonNeg, building: nonNeg, prestige: nonNeg, research: nonNeg }).strict(),
        dominationDefaultPct: z.number().int().min(10).max(100),
        roundLimitDefault: z.number().int().min(1),
      })
      .strict(),
    seasons: z.object({ roundsPerSeason: z.number().int().min(1) }).strict(),
    vision: z.object({ unit: nonNeg, army: nonNeg, claimed: nonNeg, built: nonNeg, watchtower: nonNeg }).strict(),
    startingGold: nonNeg,
    /** 0.10.0: the wagon start variant (absent = only the castle start). */
    start: z
      .object({
        wagon: z.object({ goldBonusPct: nonNeg, settleRounds: z.number().int().min(1), foundPrestige: nonNeg }).strict().optional(),
        /** 0.11.0: neighbouring fields every realm owns from the start, next to its capital (castle start only). */
        territory: z.number().int().min(0).max(6).default(0),
      })
      .strict()
      .default({ territory: 0 }),
    economy: z
      .object({
        foodPerPopulation: nonNeg,
        growthEveryRounds: z.number().int().min(1),
        growthEveryRoundsSpring: z.number().int().min(1),
        starvation: z.object({ shrinkPerRound: z.number().int().min(0), goldPenaltyAfterRounds: z.number().int().min(0), goldPenaltyPer10Pop: nonNeg }).strict(),
        maxExtensions: z.number().int().min(0),
        extensionBuildTime: z.number().int().min(0),
        capitalUpgradeTime: z.number().int().min(0),
        harvestSeason: z.enum(["spring", "summer", "autumn", "winter"]),
        market: z.object({ stepPct: nonNeg, driftPct: z.number().min(0).max(100) }).strict(),
        /** 0.8.0: gold per head of population per round; prestige per round from the capital. */
        goldPerPopulation: nonNeg.default(5),
        capitalPrestigePerRound: nonNeg.default(1),
        /** 0.9.0: food per round from the capital. */
        capitalFoodPerRound: nonNeg.default(25),
      })
      .strict(),
    /** 0.11.0: the resource research is paid with (Burning Worlds: Credits). */
    research: z.object({ currency: z.string().default("research_points") }).strict().default({ currency: "research_points" }),
    /** 0.10.0: morale (absent = no morale). Record per battle won / lost, kept within min…max; +1 advantage per `advantagePer`. */
    morale: z
      .object({ perWin: z.number().int(), perLoss: z.number().int(), min: z.number().int(), max: z.number().int(), advantagePer: z.number().int().min(1) })
      .strict()
      .optional(),
    /** Numbers of the research abilities (spec §9.12). */
    abilities: z
      .object({
        researchPointsPerGold: z.number().min(0),
        prestigeResearchPrice: z.number().min(0),
        spyNetworkRange: z.number().int().min(0),
        diversionPct: z.number().min(0).max(100),
        enemyLandHealingPct: z.number().min(0).max(100),
      })
      .strict(),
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
    /** 0.10.0: output of buildings on this terrain + % per resource; population cap per owned field. */
    outputBonusPct: z.record(z.string(), z.number()).optional(),
    populationCapBonus: nonNeg.optional(),
    /** 0.10.1: how a planet of this type is drawn on a routes map (bands and ring for gas giants, ice caps, size). */
    planet: z.object({ size: z.number().min(0.5).max(1.6).default(1), bands: z.boolean().default(false), ring: z.boolean().default(false), caps: z.boolean().default(false) }).strict().optional(),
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

const weight = z.number().int().min(0).max(31);

export const MapgenSchema = z
  .object({
    defaults: z
      .object({
        hexCount: z.number().int().min(2).max(1000),
        rivers: z.number().int().min(0).max(15),
        ruins: z.boolean(),
        camps: z.boolean(),
        // 0.10.0: any terrain ids, at most nine; the map key keeps them by position.
        weights: z.record(z.string(), weight).refine((w) => Object.keys(w).length >= 1 && Object.keys(w).length <= 9, "1 to 9 terrain weights"),
      })
      .strict(),
    /** 0.10.0: hex = every field touches six neighbours; routes = planets joined by routes. */
    topology: z.enum(["hex", "routes"]).default("hex"),
    /** Routes maps: least hex distance between planets, routes each planet gets to its nearest planets. */
    routes: z.object({ minSpacing: z.number().int().min(2), nearest: z.number().int().min(1) }).strict().optional(),
    /** Terrain the "ruins" switch of the wizard turns off. */
    ruinsTerrain: z.string().default("ruins"),
    /** The mode's own words for the wizard's map settings (e.g. "Planets" for hexCount). */
    wizardLabels: z.object({ hexCount: LocalizedTextSchema, rivers: LocalizedTextSchema, ruins: LocalizedTextSchema, camps: LocalizedTextSchema }).partial().strict().optional(),
    limits: z.object({ hexCount: z.tuple([z.number().int(), z.number().int()]) }).strict(),
    river: z.object({ minLength: z.number().int().min(1), minFords: z.number().int().min(0) }).strict(),
    wizard: z.array(z.string()),
    /**
     * 0.12.0: map variants a host can pick instead of the standard map (at most three, in this order in the map key).
     * `open` fills the map; `clusters` are round groups (a field, or a field with up to `maxRadius` rings) with open
     * land between them. Terrain weights pick the terrain inside each group. `openPct` is the default share of open land.
     */
    variants: z
      .record(
        z.string(),
        z
          .object({
            name: LocalizedTextSchema,
            hint: LocalizedTextSchema.optional(),
            open: z.object({ name: LocalizedTextSchema, terrains: z.record(z.string(), weight) }).strict(),
            clusters: z.object({ name: LocalizedTextSchema, terrains: z.record(z.string(), weight), maxRadius: z.number().int().min(0).max(3) }).strict(),
            openPct: z.number().int().min(0).max(100).multipleOf(5),
          })
          .strict(),
      )
      .refine((v) => Object.keys(v).length <= 3, "At most three map variants")
      .optional(),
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
    resource: LocalizedTextSchema.optional(),
    /** 0.13.0: a faction type (faction-types.yaml); its resource name, abilities and research are filled in on load. */
    type: z.string().optional(),
    traits: z.array(z.object({ id: z.string(), text: LocalizedTextSchema, effects: z.record(z.string(), z.union([z.number(), z.boolean()])).default({}) }).strict()).default([]),
  })
  .strict();

/**
 * 0.12.0: a faction type (faction-types.yaml, optional): what a faction created in the wizard gets — one special
 * resource, 4 research entries only it can research, and 4 abilities (as traits).
 */
export const FactionTypeSchema = z
  .object({
    name: LocalizedTextSchema,
    text: LocalizedTextSchema.optional(),
    resource: z.object({ name: LocalizedTextSchema }).strict(),
    research: z
      .array(z.object({ name: LocalizedTextSchema, cost: z.number().int().min(0), text: LocalizedTextSchema.optional(), effects: z.record(z.string(), z.union([z.number(), z.boolean()])).optional() }).strict())
      .length(4),
    abilities: z.array(z.object({ name: LocalizedTextSchema, text: LocalizedTextSchema, effects: z.record(z.string(), z.union([z.number(), z.boolean()])).default({}) }).strict()).length(4),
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
    harvestPerFoodBuilding: z.number().default(0),
  })
  .strict();

const SoldierTemplateSchema = z
  .object({ kind: z.enum(["character", "unit"]), name: z.string().min(1), typeId: z.string(), models: z.number().int().min(1), points: z.number().int().min(0) })
  .strict();

/** 0.10.0: food ships carry food to armies in hostile land. */
const FoodShipsSchema = z.object({ capacity: z.number().int().min(1), cost: z.record(z.string(), nonNeg), shrinkPct: z.number().min(0).max(100) }).strict();

export const UnitsSchema = z
  .object({
    types: z.record(z.string(), z.object({ name: LocalizedTextSchema, shape: z.string().optional(), baseLimit: z.number().int().min(0) }).strict()),
    population: z.object({ character: nonNeg, perTenModels: nonNeg, minPerUnit: nonNeg }).strict(),
    recruitment: z.object({ goldPerRound: z.number().positive(), minRounds: z.number().int().min(1) }).strict(),
    supply: z
      .object({
        streakForBonus: z.number().int().min(1),
        goods: z.record(z.string(), z.object({ name: LocalizedTextSchema, character: nonNeg, perModel: nonNeg, siege: nonNeg, bonus: LocalizedTextSchema }).strict()),
      })
      .strict(),
    startForces: z.array(z.object({ name: LocalizedTextSchema, soldiers: z.array(SoldierTemplateSchema).min(1) }).strict()),
      foodShips: FoodShipsSchema.optional(),
  })
  .strict();

const roll2d6Keys = z.enum(["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
export const BattleSchema = z
  .object({
    fieldSizes: z.array(z.object({ maxPoints: nonNeg.nullable(), size: z.string(), terrain: z.number().int().min(0) }).strict()).min(1),
    tacticalAdvantage: z.array(z.object({ min: z.number().int(), text: LocalizedTextSchema }).strict()),
    hungerAdvantage: z.number().int(),
    retreat: z.object({ attackerAp: nonNeg, defenderAp: nonNeg }).strict(),
    reinforcement: z.object({ range: z.number().int().min(0), repeatWithinRounds: z.number().int().min(0), repeatRange: z.number().int().min(0) }).strict(),
    unavailableRoundsBelowHalf: z.number().int().min(0),
    rewards: z.object({ goldPerDestroyedEnemyUnit: nonNeg, winnerGold: nonNeg, winnerPrestige: nonNeg }).strict(),
    plunder: z.object({ perKilledCharacter: nonNeg, perKilledUnit: nonNeg, perDecimatedUnit: nonNeg }).strict(),
    takeOverOrPlunder: z.object({ takeOverControl: nonNeg, plunderShareOfBuildCostPct: nonNeg }).strict(),
    neutralCamp: z.object({ points: nonNeg, plunder: nonNeg }).strict(),
    /** 0.13.0: the resource plunder is paid in (a mode without a plunder resource can pay it as Credits: gold). */
    plunderResource: z.string().default("plunder"),
    /** 0.12.0: neutral armies and bases (only with the campaign's neutrals setting). Defaults are TEMPORARY. */
    neutrals: z
      .object({ armyPoints: nonNeg, armyPlunder: nonNeg, basePoints: nonNeg, basePlunder: nonNeg, fieldsPerBase: z.number().int().min(5), armiesPerBase: z.number().int().min(1) })
      .strict()
      .default({ armyPoints: 300, armyPlunder: 30, basePoints: 600, basePlunder: 80, fieldsPerBase: 30, armiesPerBase: 2 }),
    injuries: z
      .object({
        character: z
          .object({
            d3: z.array(z.object({ roll: z.number().int().min(1).max(3), text: LocalizedTextSchema, rollTwoD6: z.boolean().default(false) }).strict()).length(3),
            twoD6: z.record(roll2d6Keys, z.object({ text: LocalizedTextSchema, rounds: z.number().int().min(0).optional() }).strict()),
          })
          .strict(),
        unit: z.object({ d6: z.array(z.object({ rolls: z.array(z.number().int().min(1).max(6)), text: LocalizedTextSchema }).strict()).length(3) }).strict(),
      })
      .strict(),
  })
  .strict();

const MerchantTypesSchema = z
      .object({
        A: z.object({ name: LocalizedTextSchema, goods: z.array(z.string()), priceFactor: nonNeg, maxOffers: z.number().int().min(1), maxPerOffer: z.number().int().min(1) }).strict(),
        B: z.object({ name: LocalizedTextSchema, hostList: z.boolean(), maxOffers: z.number().int().min(1).default(3) }).strict(),
        C: z.object({ name: LocalizedTextSchema, goods: z.array(z.string()), priceFactor: nonNeg, offers: z.number().int().min(1), maxPerOffer: z.number().int().min(1).default(10) }).strict(),
      })
      .strict();
/** Merchants who never come: fills the table of a mode without merchants. */
const NO_MERCHANTS = {
  A: { name: { en: "-", de: "-" }, goods: [], priceFactor: 1, maxOffers: 1, maxPerOffer: 1 },
  B: { name: { en: "-", de: "-" }, hostList: false, maxOffers: 1 },
  C: { name: { en: "-", de: "-" }, goods: [], priceFactor: 1, offers: 1, maxPerOffer: 1 },
};

export const MerchantsSchema = z
  .object({
    /** 0.11.0: false = no merchants after big battles or from events; the rest may then be left out. */
    enabled: z.boolean().default(true),
    threshold: nonNeg.optional(),
    types: MerchantTypesSchema.optional(),
    basePrices: z.record(z.string(), nonNeg).default({}),
    items: z
      .array(z.object({ name: z.string().min(1), cost: nonNeg, chance: z.number().min(0).max(100), description: z.string().default(""), equippableFor: z.array(z.string()).default([]) }).strict())
      .default([]),
  })
  .strict()
  .superRefine((m, ctx) => {
    if (!m.enabled) return;
    if (m.threshold === undefined) ctx.addIssue({ code: "custom", path: ["threshold"], message: "The threshold is needed while merchants are on" });
    if (!m.types) ctx.addIssue({ code: "custom", path: ["types"], message: "The merchant types are needed while merchants are on" });
  })
  .transform((m) => ({ ...m, threshold: m.threshold ?? 0, types: m.types ?? NO_MERCHANTS }));

const amounts = z.record(z.string(), z.number());
/** Effects are open: later stages add keys. Values must be simple. */
const EffectSchema = z
  .object({ produces: amounts.optional(), consumes: amounts.optional() })
  .catchall(z.union([z.number(), z.boolean(), z.string(), amounts]));

const ExtensionSchema = z
  .object({
    name: LocalizedTextSchema,
    keywords: z.array(z.string()).default([]),
    cost: amounts,
    upkeep: amounts.default({}),
    buildTime: z.number().int().min(0).optional(),
    effect: EffectSchema.default({}),
    requires: z.string().nullable(),
    /** 0.9.0: name of the sign shown for it (a glyph of the app; unknown names show the first letter). */
    icon: z.string().optional(),
  })
  .strict();

const CapitalLevelSchema = z
  .object({
    name: LocalizedTextSchema,
    after: z.string().nullable(),
    branch: z.string().optional(),
    cost: amounts,
    populationCap: z.number().int().min(0),
    researchPerRound: nonNeg,
    goldMax: nonNeg.nullable(),
    /** 0.11.0: Credits (gold) the capital pays per round. */
    goldPerRound: nonNeg.default(0),
    note: LocalizedTextSchema.optional(),
  })
  .strict();

export const BuildingSchema = z
  .object({
    name: LocalizedTextSchema,
    slot: z.boolean().default(true),
    keywords: z.array(z.string()).default([]),
    cost: amounts.default({}),
    upkeep: amounts.default({}),
    buildTime: z.number().int().min(0).default(0),
    effect: EffectSchema.default({}),
    requires: z.string().nullable().default(null),
    extensions: z.record(z.string(), ExtensionSchema).default({}),
    levels: z.record(z.string(), CapitalLevelSchema).optional(),
    /** 0.9.0: name of the sign shown for it (a glyph of the app; unknown names show the first letter). */
    icon: z.string().optional(),
  })
  .strict();

/** `text` (0.8.0): one sentence on what the entry is for, shown behind its "i". */
export const ResearchNodeSchema = z
  .object({
    name: LocalizedTextSchema,
    cost: z.number().int().min(0),
    unlocks: z.array(z.string()),
    text: LocalizedTextSchema.optional(),
    /** 0.13.0: effects once researched (the keys of faction abilities), and the resource that pays it. */
    effects: z.record(z.string(), z.union([z.number(), z.boolean()])).optional(),
    currency: z.string().optional(),
  })
  .strict();
export const ResearchTierSchema = z
  .object({
    name: LocalizedTextSchema,
    requires: z.string(),
    groups: z.record(
      z.string(),
      z
        .object({
          name: LocalizedTextSchema,
          exclusive: z.boolean().default(false),
          /** 0.12.0: only these factions can research the group (created factions get their own group). */
          factions: z.array(z.string()).optional(),
          nodes: z.record(z.string(), ResearchNodeSchema),
        })
        .strict(),
    ),
  })
  .strict();

/** Realm modifiers from edicts, decrees and events (numbers add up). */
export const ModsSchema = z
  .object({
    productionPct: z.number(),
    goldIncomePct: z.number(),
    marketPct: z.number(),
    tacticalHome: z.number(),
    roadCostPct: z.number(),
    quarantine: z.number(),
    extraMove: z.number(),
    noMove: z.number(),
    townProductionPct: z.number(),
    /** 0.9.0: 1 = the realm's population does not grow. */
    noGrowth: z.number(),
  })
  .partial()
  .strict();

const posInt = z.number().int().min(1);

/** What an edict, ritual, event or catastrophe does (see edicts.yaml, "Effects"). */
export const RealmEffectSchema = z
  .object({
    target: z.enum(["none", "ownField", "infectedOwnField", "neighborField", "realm", "lostSoldier"]).optional(),
    gain: z.record(z.string(), z.number()).optional(),
    mods: ModsSchema.optional(),
    rounds: posInt.optional(),
    then: z.object({ mods: ModsSchema, rounds: posInt }).strict().optional(),
    action: z.enum(["cure", "infect", "spawnUnit", "spy", "revive", "merchant", "blockField", "unrest"]).optional(),
    chancePct: z.number().min(0).max(100).optional(),
    unit: z.object({ name: z.string().min(1), typeId: z.string(), models: posInt, points: nonNeg }).strict().optional(),
    fields: posInt.optional(),
    terrain: z.string().optional(),
    building: z.string().optional(),
  })
  .strict();

const EdictSchema = z
  .object({
    name: LocalizedTextSchema,
    text: LocalizedTextSchema,
    cost: z.record(z.string(), nonNeg),
    costGrowthPerUse: nonNeg.optional(),
    cooldown: z.number().int().min(0),
    discoveryChancePct: z.number().min(0).max(100).optional(),
    effect: RealmEffectSchema,
  })
  .strict();

export const EdictsSchema = z
  .object({
    interventions: z.record(z.string(), EdictSchema),
    rituals: z.record(z.string(), EdictSchema.extend({ faction: z.string() }).strict()),
    // cost / delay (0.9.0): paid once when issued (ap allowed); rounds until it takes effect / until a revoke does.
    decrees: z.record(
      z.string(),
      z
        .object({
          name: LocalizedTextSchema,
          text: LocalizedTextSchema,
          cost: z.record(z.string(), nonNeg).optional(),
          delay: z.object({ on: z.number().int().min(0), off: z.number().int().min(0) }).strict().optional(),
          upkeep: z.record(z.string(), nonNeg),
          mods: ModsSchema,
        })
        .strict(),
    ),
    disease: z.object({ productionPenaltyPct: z.number().min(0).max(100), spreadChancePct: z.number().min(0).max(100) }).strict(),
  })
  .strict();

export const EventsSchema = z
  .object({
    random: z
      .object({
        chancePct: z.number().min(0).max(100),
        enemyTerritoryBonusPct: z.number().min(0).max(100),
        events: z.record(
          z.string(),
          z.object({ name: LocalizedTextSchema, text: LocalizedTextSchema, weight: posInt, bad: z.boolean(), requires: z.string().optional(), effect: RealmEffectSchema }).strict(),
        ),
      })
      .strict(),
    catastrophes: z.record(z.string(), z.object({ name: LocalizedTextSchema, text: LocalizedTextSchema, effect: RealmEffectSchema }).strict()),
  })
  .strict();

export const TREATY_KINDS = ["non_aggression", "trade_agreement", "peace_treaty", "alliance", "blood_pact"] as const;

const TreatySchema = z
  .object({
    name: LocalizedTextSchema,
    text: LocalizedTextSchema,
    requires: z.string().nullable(),
    advanced: z.boolean(),
    noAttack: z.boolean(),
    passage: z.boolean(),
    sharedVision: z.boolean(),
    sharedVictory: z.boolean(),
    trade: z.boolean(),
    noticeRounds: z.number().int().min(0),
  })
  .strict();

const TreatiesSchema = z.object(Object.fromEntries(TREATY_KINDS.map((k) => [k, TreatySchema])) as Record<(typeof TREATY_KINDS)[number], typeof TreatySchema>).strict();
/** A treaty nobody can sign: fills the table of a mode without diplomacy. */
const NO_TREATY = { name: { en: "-", de: "-" }, text: { en: "-", de: "-" }, requires: null, advanced: false, noAttack: false, passage: false, sharedVision: false, sharedVictory: false, trade: false, noticeRounds: 0 };

export const DiplomacySchema = z
  .object({
    /** 0.11.0: false = the mode has no diplomacy (no treaties, offers, deliveries or talks); the rest may then be left out. */
    enabled: z.boolean().default(true),
    arrivalRounds: z.number().int().min(0).default(1),
    treaties: TreatiesSchema.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.enabled && !d.treaties) ctx.addIssue({ code: "custom", path: ["treaties"], message: "The treaties are needed while diplomacy is on" });
  })
  .transform((d) => ({ ...d, treaties: d.treaties ?? (Object.fromEntries(TREATY_KINDS.map((k) => [k, NO_TREATY])) as z.output<typeof TreatiesSchema>) }));

/** An ability unlocked by research: passive when cost is null, else bought with `cost` and usable again after `cooldown` rounds. */
export const AbilitySchema = z
  .object({
    name: LocalizedTextSchema,
    text: LocalizedTextSchema,
    cost: z.record(z.string(), nonNeg).nullable(),
    cooldown: z.number().int().min(0).nullable(),
    /** How many rounds an active ability lasts (rumors, ceasefire). */
    rounds: z.number().int().min(1).optional(),
  })
  .strict();

/** What an operation pays out (0.10.0). */
const OperationResultSchema = z
  .object({
    resources: z.record(z.string(), z.number()).optional(),
    population: z.number().int().optional(),
    slots: z.number().int().min(0).optional(),
    morale: z.number().int().optional(),
    cure: z.boolean().optional(),
    reveal: z.object({ range: z.number().int().min(1), rounds: z.number().int().min(1) }).strict().optional(),
  })
  .strict();

/** An operation on an own field (0.10.0): costs AP and resources, runs `rounds`, then pays out. */
export const OperationSchema = z
  .object({
    name: LocalizedTextSchema,
    text: LocalizedTextSchema,
    icon: z.string().optional(),
    rounds: z.number().int().min(1),
    cost: z.record(z.string(), nonNeg),
    /** Only on these terrains (absent = everywhere). */
    terrain: z.array(z.string()).optional(),
    requires: z.string().nullable().optional(),
    oncePerField: z.boolean().optional(),
    result: OperationResultSchema.optional(),
    chance: z.object({ pct: z.number().min(0).max(100), success: OperationResultSchema, failure: OperationResultSchema.optional() }).strict().optional(),
  })
  .strict();

/** A start mission: a quest each realm may pick secretly at the start (spec §9.21). */
export const MissionSchema = z
  .object({
    name: LocalizedTextSchema,
    story: LocalizedTextSchema,
    objective: LocalizedTextSchema,
    reward: z.record(z.string(), nonNeg),
    penalty: z.record(z.string(), nonNeg),
    deadlineRounds: z.number().int().min(1).nullable(),
  })
  .strict();

export const FILE_SCHEMAS = {
  mode: ModeMetaSchema,
  rules: RulesSchema,
  terrain: z.record(z.string(), TerrainSchema),
  mapgen: MapgenSchema,
  resources: z.record(z.string(), ResourceSchema),
  buildings: z.record(z.string(), BuildingSchema),
  research: z.record(z.string(), ResearchTierSchema),
  factions: z.record(z.string(), FactionSchema),
  seasons: z.array(SeasonSchema).length(4),
  weather: z.record(z.string(), WeatherSchema),
  battle: BattleSchema,
  merchants: MerchantsSchema,
  edicts: EdictsSchema,
  abilities: z.record(z.string(), AbilitySchema),
  missions: z.record(z.string(), MissionSchema),
  operations: z.record(z.string(), OperationSchema),
  events: EventsSchema,
  diplomacy: DiplomacySchema,
  units: UnitsSchema,
  labels: z.record(z.string(), LocalizedTextSchema),
} as const;

/** 0.12.0: mode files that may be left out. */
export const OPTIONAL_FILE_SCHEMAS = {
  "faction-types": z.record(z.string(), FactionTypeSchema),
} as const;
