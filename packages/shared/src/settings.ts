import { FactionConfigSchema } from "./faction-config.js";
import { PriceListSchema } from "./price-list.js";
import { z } from "zod";

const MAP_KEY = /^MAP-[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/;

/** Campaign settings chosen in the wizard (step 2–4). Shared by server and client. */
export const CampaignSettingsSchema = z
  .object({
    playerCount: z.number().int().min(1).max(25),
    apPerRound: z.number().int().min(1).max(10),
    maxAp: z.number().int().min(1).max(30),
    startingGold: z.number().int().min(0).max(1_000_000),
    fogOfWar: z.boolean(),
    randomEvents: z.boolean(),
    visibleBattles: z.boolean(),
    randomSpawn: z.boolean(),
    teams: z.boolean(),
    advancedDiplomacy: z.boolean(),
    allowDuplicateFactions: z.boolean(),
    lockManualDice: z.boolean(),
    merchantThreshold: z.number().int().min(0),
    /** 0.12.0: recruits and soldier upgrades wait for the host (or the deputy, a player) to approve them. */
    purchaseApproval: z.object({ enabled: z.boolean(), deputy: z.string().nullable() }).strict().optional(),
    /** 0.12.0: the price list the campaign starts with (equipment to buy). */
    priceList: PriceListSchema.optional(),
    /** 0.12.0: factions created in the wizard (modes with faction types); they replace the mode's factions. */
    factionConfig: FactionConfigSchema.optional(),
    campaignTheme: z.enum(["fantasy", "scifi", "player"]),
    startVariant: z.enum(["castle", "wagon"]),
    victory: z.enum(["annihilation", "domination", "roundLimit", "host"]),
    /** Domination victory: share of claimable fields in % (spec §9.24). */
    dominationPct: z.number().int().min(10).max(100).default(60),
    /** Round-limit victory: the campaign ends after this round. */
    roundLimit: z.number().int().min(1).max(500).default(36),
    /** The round advances by itself when every player is ready (spec §8). */
    inactiveHost: z.boolean().default(false),
    /** Start missions (spec §9.21): which missions are offered (empty = all) and how many each player chooses from. */
    startMissions: z.object({ enabled: z.boolean(), offered: z.array(z.string()), choices: z.number().int().min(2).max(4) }).strict().optional(),
    /** 0.12.0: neutral armies and bases; the chance (%) that a base sends out an army at a round change. */
    neutrals: z.object({ enabled: z.boolean(), chancePct: z.number().int().min(0).max(100) }).strict().optional(),
    mapKey: z.string().refine((k) => k === "" || MAP_KEY.test(k.toUpperCase()), "Invalid map key"),
    labels: z.record(z.string(), z.string().max(40)),
  })
  .refine((s) => s.maxAp >= s.apPerRound, { path: ["maxAp"], message: "maxAp must be at least apPerRound" });

export type CampaignSettings = z.infer<typeof CampaignSettingsSchema>;
