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
]);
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
