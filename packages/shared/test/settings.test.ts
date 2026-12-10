import { describe, expect, it } from "vitest";
import { CampaignSettingsSchema, type CampaignSettings } from "@warforge/shared";

const valid: CampaignSettings = {
  playerCount: 4, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: true, visibleBattles: false,
  randomSpawn: false, teams: false, advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false,
  merchantThreshold: 800, campaignTheme: "player", startVariant: "castle", victory: "annihilation", mapKey: "", labels: {},
};

describe("CampaignSettingsSchema", () => {
  it("accepts the wizard defaults", () => {
    expect(CampaignSettingsSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects more than 25 players", () => {
    expect(CampaignSettingsSchema.safeParse({ ...valid, playerCount: 26 }).success).toBe(false);
  });
  it("rejects max AP below AP per round", () => {
    const res = CampaignSettingsSchema.safeParse({ ...valid, apPerRound: 4, maxAp: 3 });
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]!.path).toEqual(["maxAp"]);
  });
  it("rejects a malformed map key but accepts an empty one", () => {
    expect(CampaignSettingsSchema.safeParse({ ...valid, mapKey: "MAP-1" }).success).toBe(false);
    expect(CampaignSettingsSchema.safeParse({ ...valid, mapKey: "MAP-01234-56789-ABCDE-FGHJK" }).success).toBe(true);
  });
});
