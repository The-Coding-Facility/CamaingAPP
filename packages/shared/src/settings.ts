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
    campaignTheme: z.enum(["fantasy", "scifi", "player"]),
    startVariant: z.enum(["castle", "wagon"]),
    victory: z.enum(["annihilation", "domination", "roundLimit", "host"]),
    mapKey: z.string().refine((k) => k === "" || MAP_KEY.test(k.toUpperCase()), "Invalid map key"),
    labels: z.record(z.string(), z.string().max(40)),
  })
  .refine((s) => s.maxAp >= s.apPerRound, { path: ["maxAp"], message: "maxAp must be at least apPerRound" });

export type CampaignSettings = z.infer<typeof CampaignSettingsSchema>;
