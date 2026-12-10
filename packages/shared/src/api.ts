import { z } from "zod";

export const RegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(2).max(32),
});
export const LoginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
export const ResetRequestSchema = z.object({ email: z.string().trim().toLowerCase().email() });
export const ResetConfirmSchema = z.object({ token: z.string().min(10), password: z.string().min(8).max(200) });

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
}

export interface AuthResponse {
  token: string;
  user: UserDto;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

import { CampaignSettingsSchema, type CampaignSettings } from "./settings.js";

export interface LocalizedTextDto {
  en: string;
  de: string;
}

/** What the client needs about a mode to run the wizard. */
export interface ModeSummary {
  id: string;
  name: LocalizedTextDto;
  version: string;
  wip: boolean;
  defaultTheme: "fantasy" | "scifi";
  wizard: string[];
  factions: { id: string; name: LocalizedTextDto; resource: LocalizedTextDto }[];
  labels: Record<string, LocalizedTextDto>;
  mapgenDefaults: { hexCount: number; rivers: number; ruins: boolean; camps: boolean; weights: Record<string, number> };
  mapgenLimits: { hexCount: [number, number] };
  defaults: { apPerRound: number; maxAp: number; startingGold: number; merchantThreshold: number };
}

export type CampaignStatus = "setup" | "active" | "ended" | "archived";

export interface CampaignSummary {
  id: string;
  name: string;
  modeId: string;
  status: CampaignStatus;
  round: number;
  playerCount: number;
  joinedCount: number;
  isHost: boolean;
  createdAt: string;
}

export interface CampaignMember {
  userId: string;
  displayName: string;
  playerId: string;
  factionId: string;
  color: string;
}

export type CampaignDetail = CampaignSummary & {
  settings: CampaignSettings;
  members: CampaignMember[];
  myPlayerId: string | null;
  /** Only for the host. */
  inviteCode?: string;
};

export const CreateCampaignSchema = z.object({
  name: z.string().trim().min(3).max(60),
  modeId: z.string().min(1),
  settings: CampaignSettingsSchema,
});

export const INVITE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
export const JoinCampaignSchema = z.object({
  inviteCode: z.string().trim().toUpperCase().regex(INVITE_PATTERN),
  factionId: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((c) => c.toLowerCase()),
});

const GearSchema = z.object({ name: z.string().trim().min(1).max(60), description: z.string().max(500) });
export const NewSoldierSchema = z.object({
  kind: z.enum(["character", "unit"]),
  name: z.string().trim().min(1).max(60),
  typeId: z.string(),
  heroType: z.string().max(60).optional(),
  models: z.number().int().min(1).max(1000),
  points: z.number().int().min(0).max(100000),
  equipment: z.array(GearSchema).max(20),
  skills: z.array(GearSchema).max(20),
  notes: z.string().max(1000).optional(),
});
const ids = z.array(z.string()).min(1).max(200);
const OutcomesSchema = z.record(z.string(), z.enum(["survived", "belowHalf", "destroyed", "fallen"]));

export const CommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("planMove"), forceId: z.string(), to: z.string() }),
  z.object({ type: z.literal("cancelMove"), forceId: z.string() }),
  z.object({ type: z.literal("claimField"), fieldId: z.string() }),
  z.object({ type: z.literal("setReady"), ready: z.boolean() }),
  z.object({ type: z.literal("build"), fieldId: z.string(), buildingId: z.string() }),
  z.object({ type: z.literal("extend"), fieldId: z.string(), instanceId: z.string(), extensionId: z.string() }),
  z.object({ type: z.literal("demolish"), fieldId: z.string(), instanceId: z.string(), extensionId: z.string().optional() }),
  z.object({ type: z.literal("setStaffed"), fieldId: z.string(), instanceId: z.string(), key: z.string(), on: z.boolean() }),
  z.object({ type: z.literal("upgradeCapital"), level: z.string() }),
  z.object({ type: z.literal("research"), nodeId: z.string() }),
  z.object({ type: z.literal("road"), fieldId: z.string(), build: z.boolean() }),
  z.object({ type: z.literal("trade"), resourceId: z.string(), amount: z.number().int().min(1).max(100000), side: z.enum(["buy", "sell"]) }),
  z.object({ type: z.literal("recruit"), fieldId: z.string(), siteId: z.string(), soldier: NewSoldierSchema }),
  z.object({ type: z.literal("cancelRecruit"), recruitmentId: z.string() }),
  z.object({ type: z.literal("split"), forceId: z.string(), soldierIds: ids, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("merge"), fieldId: z.string(), soldierIds: ids, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("cancelMerge"), mergeId: z.string() }),
  z.object({ type: z.literal("setSupply"), forceId: z.string(), good: z.string(), on: z.boolean() }),
  z.object({ type: z.literal("renameForce"), forceId: z.string(), name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("retreat"), battleId: z.string() }),
  z.object({ type: z.literal("reportBattle"), battleId: z.string(), winner: z.string(), outcomes: OutcomesSchema }),
  z.object({ type: z.literal("rollFate"), battleId: z.string(), soldierId: z.string(), value: z.number().int().optional() }),
  z.object({ type: z.literal("battleChoice"), battleId: z.string(), choice: z.enum(["takeOver", "plunder"]) }),
  z.object({ type: z.literal("merchantBuy"), offerId: z.string(), lineId: z.string(), amount: z.number().int().min(1).max(1000) }),
]);

const WoundSchema = z.object({ text: z.string().max(40), roll: z.number().int(), roundsLeft: z.number().int().min(0).nullable() });
export const HostCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("decideBattle"), battleId: z.string(), winner: z.string(), outcomes: OutcomesSchema }),
  z.object({ type: z.literal("rollFate"), battleId: z.string(), soldierId: z.string(), value: z.number().int().optional() }),
  z.object({ type: z.literal("battleChoice"), battleId: z.string(), choice: z.enum(["takeOver", "plunder"]) }),
  z.object({
    type: z.literal("editSoldier"),
    forceId: z.string(),
    soldierId: z.string(),
    patch: z
      .object({
        name: z.string().trim().min(1).max(60),
        heroType: z.string().max(60),
        typeId: z.string(),
        models: z.number().int().min(1).max(1000),
        points: z.number().int().min(0).max(100000),
        equipment: z.array(GearSchema).max(20),
        skills: z.array(GearSchema).max(20),
        notes: z.string().max(1000),
        wounds: z.array(WoundSchema).max(20),
        unavailableRounds: z.number().int().min(0).max(99),
        experience: z.number().int().min(0).max(99),
      })
      .partial(),
  }),
  z.object({ type: z.literal("removeSoldier"), forceId: z.string(), soldierId: z.string() }),
]);
export const HostCommandBodySchema = z.object({ command: HostCommandSchema, expectedRound: z.number().int().min(0) });
export const CommandBodySchema = z.object({ command: CommandSchema, expectedRound: z.number().int().min(0) });
export const ExpectedRoundSchema = z.object({ expectedRound: z.number().int().min(0) });

export type WsMessage = { type: "campaign-updated"; campaignId: string; round: number };

/** What a player sees after entering an invite code, before choosing faction and color. */
export interface InvitePreview {
  id: string;
  name: string;
  modeId: string;
  status: CampaignStatus;
  playerCount: number;
  joinedCount: number;
  allowDuplicateFactions: boolean;
  takenFactions: string[];
  takenColors: string[];
}
