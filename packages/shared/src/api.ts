import { PriceListSchema } from "./price-list.js";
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
  /** After registering: the admin's welcome message, if any. */
  welcome?: { en: string; de: string } | null;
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
  /** The mode key: the id for the newest version, "<id>@<version>" for an archived one (0.12.0). */
  id: string;
  name: LocalizedTextDto;
  version: string;
  /** 0.12.0: the mode this version belongs to, and whether it is the newest (absent from older servers: newest). */
  base?: string;
  latest?: boolean;
  wip: boolean;
  defaultTheme: "fantasy" | "scifi";
  wizard: string[];
  /** 0.13.0: with its faction type and its abilities (texts). */
  factions: { id: string; name: LocalizedTextDto; resource?: LocalizedTextDto; type?: string; abilities?: LocalizedTextDto[] }[];
  labels: Record<string, LocalizedTextDto>;
  mapgenDefaults: { hexCount: number; rivers: number; ruins: boolean; camps: boolean; weights: Record<string, number> };
  mapgenLimits: { hexCount: [number, number] };
  /** 0.10.0: map kind, names of the weighted terrains, and the mode's own words for the map settings. */
  topology?: "hex" | "routes";
  terrainNames?: Record<string, LocalizedTextDto>;
  mapgenLabels?: Partial<Record<"hexCount" | "rivers" | "ruins" | "camps", LocalizedTextDto>>;
  /** 0.12.0: faction types for factions created in the wizard (Burning Worlds). */
  factionTypes?: { id: string; name: LocalizedTextDto; text?: LocalizedTextDto; resource: LocalizedTextDto; research: LocalizedTextDto[]; abilities: LocalizedTextDto[] }[];
  /** 0.12.0: map variants in map-key order (variant 1, 2, 3). */
  mapVariants?: { id: string; name: LocalizedTextDto; hint?: LocalizedTextDto; open: LocalizedTextDto; clusters: LocalizedTextDto; openPct: number }[];
  defaults: { apPerRound: number; maxAp: number; startingGold: number; merchantThreshold: number };
  /** Start missions the host can offer (absent for older servers). */
  missions?: { id: string; name: LocalizedTextDto }[];
  /** 0.10.0: the wagon start, when the mode has one. */
  wagon?: { goldBonusPct: number; settleRounds: number };
  /** 0.11.0: false when the mode has no diplomacy / no merchants (absent for older servers = true). */
  diplomacy?: boolean;
  merchants?: boolean;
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
  /** The member's own e-mail notification setting (server campaigns only). */
  emailNotifications?: boolean;
  /** Test mode: players take turns on one device (each turn behind a hand-over screen). */
  passAndPlay?: boolean;
  /** Pass & Play: players who protect their turn with a PIN. */
  pinPlayers?: string[];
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
/** 0.12.0: equipment picked from the price list. */
const ItemPicksSchema = z.array(z.object({ itemId: z.string().max(20), count: z.number().int().min(1).max(99) })).max(20);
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
const goods = z.record(z.string(), z.number().int().min(0).max(1_000_000));
const speaker = z.string().min(1).max(60);
const TreatyKindSchema = z.enum(["non_aggression", "trade_agreement", "peace_treaty", "alliance", "blood_pact"]);
const isoDate = z.string().max(40);
/** Chat and calendar commands, for players and the host. */
const SOCIAL = [
  z.object({ type: z.literal("sendMessage"), channel: z.enum(["direct", "proclamation", "prayer"]), to: speaker.optional(), text: z.string().max(1000) }),
  z.object({ type: z.literal("proposeAppointment"), title: z.string().max(100), at: isoDate, invitees: z.array(speaker).min(1).max(30), battleId: z.string().optional() }),
  z.object({ type: z.literal("answerAppointment"), appointmentId: z.string(), answer: z.enum(["accepted", "declined"]) }),
  z.object({ type: z.literal("counterAppointment"), appointmentId: z.string(), at: isoDate }),
  z.object({ type: z.literal("deleteAppointment"), appointmentId: z.string() }),
] as const;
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
  z.object({ type: z.literal("recruit"), fieldId: z.string(), siteId: z.string(), soldier: NewSoldierSchema, items: ItemPicksSchema.optional() }),
  z.object({ type: z.literal("cancelRecruit"), recruitmentId: z.string() }),
  z.object({ type: z.literal("split"), forceId: z.string(), soldierIds: ids, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("merge"), fieldId: z.string(), soldierIds: ids, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("cancelMerge"), mergeId: z.string() }),
  z.object({ type: z.literal("setSupply"), forceId: z.string(), good: z.string(), on: z.boolean() }),
  z.object({ type: z.literal("renameForce"), forceId: z.string(), name: z.string().trim().min(1).max(60) }),
  // 0.12.0: soldier upgrades and purchase approval
  z.object({ type: z.literal("upgradeSoldier"), forceId: z.string(), soldierId: z.string(), points: z.number().int().min(0).max(100000), equipment: z.array(GearSchema).max(20), items: ItemPicksSchema.optional() }),
  z.object({ type: z.literal("decideApproval"), requestId: z.string(), decision: z.enum(["approve", "reject", "correct"]), price: z.number().int().min(0).max(1_000_000).optional() }),
  z.object({ type: z.literal("retreat"), battleId: z.string() }),
  z.object({ type: z.literal("reportBattle"), battleId: z.string(), winner: z.string(), outcomes: OutcomesSchema }),
  z.object({ type: z.literal("rollFate"), battleId: z.string(), soldierId: z.string(), value: z.number().int().optional() }),
  z.object({ type: z.literal("battleChoice"), battleId: z.string(), choice: z.enum(["takeOver", "plunder"]) }),
  z.object({ type: z.literal("merchantBuy"), offerId: z.string(), lineId: z.string(), amount: z.number().int().min(1).max(1000) }),
  z.object({ type: z.literal("issueEdict"), edictId: z.string(), fieldId: z.string().optional(), targetPlayerId: z.string().optional(), soldierId: z.string().optional() }),
  z.object({ type: z.literal("setDecree"), decreeId: z.string(), on: z.boolean() }),
  z.object({ type: z.literal("proposeTreaty"), to: z.string(), kind: TreatyKindSchema }),
  z.object({ type: z.literal("proposeSwap"), to: z.string(), give: goods, get: goods }),
  z.object({ type: z.literal("answerOffer"), offerId: z.string(), accept: z.boolean() }),
  z.object({ type: z.literal("withdrawOffer"), offerId: z.string() }),
  z.object({ type: z.literal("cancelTreaty"), treatyId: z.string() }),
  z.object({ type: z.literal("sendResources"), to: z.string(), resources: goods }),
  ...SOCIAL,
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
  z.object({ type: z.literal("triggerCatastrophe"), catastropheId: z.string(), fieldIds: z.array(z.string()).max(200).optional() }),
  z.object({ type: z.literal("createOffer"), from: z.string(), to: z.string(), kind: TreatyKindSchema }),
  z.object({ type: z.literal("setTeam"), playerId: z.string(), team: z.string().max(40).nullable() }),
  z.object({
    type: z.literal("saveQuest"),
    quest: z.object({
      id: z.string().optional(),
      name: z.string().max(100),
      story: z.string().max(4000),
      objective: z.string().max(1000),
      reward: goods,
      penalty: goods,
      participants: z.array(z.string()).max(30),
      visibleTo: z.union([z.literal("all"), z.array(z.string()).max(30)]),
      deadlineRound: z.number().int().min(1).nullable(),
      immediately: z.boolean(),
    }),
  }),
  z.object({ type: z.literal("resolveQuest"), questId: z.string(), status: z.enum(["done", "failed"]) }),
  z.object({ type: z.literal("setResources"), playerId: z.string(), resources: goods }),
  z.object({ type: z.literal("announce"), to: z.union([z.literal("all"), z.array(z.string()).min(1).max(30)]), text: z.string().max(1000) }),
  z.object({ type: z.literal("removePlayer"), playerId: z.string() }),
  z.object({
    type: z.literal("updateSettings"),
    patch: z.object({ inactiveHost: z.boolean(), lockManualDice: z.boolean(), randomEvents: z.boolean(), visibleBattles: z.boolean(), purchaseApproval: z.object({ enabled: z.boolean(), deputy: z.string().nullable() }).strict() }).partial(),
  }),
  z.object({ type: z.literal("decideApproval"), requestId: z.string(), decision: z.enum(["approve", "reject", "correct"]), price: z.number().int().min(0).max(1_000_000).optional() }),
  z.object({ type: z.literal("endCampaign"), winners: z.array(z.string()).max(30) }),
  z.object({ type: z.literal("setPriceList"), list: PriceListSchema.nullable() }),
  ...SOCIAL,
]);
export const EmailNotificationsSchema = z.object({ email: z.boolean() });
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
  /** 0.12.0: the campaign's factions (created factions replace the mode's). */
  factions?: { id: string; name: LocalizedTextDto; resource?: LocalizedTextDto; type?: string; abilities?: LocalizedTextDto[] }[];
}

/** An idea or a bug report (spec §7 feedback button). */
export const FeedbackSchema = z.object({ kind: z.enum(["bug", "idea"]), text: z.string().trim().min(1).max(2000), page: z.string().max(40).optional() }).strict();
export type FeedbackInput = z.infer<typeof FeedbackSchema>;
export interface FeedbackItem {
  id: string;
  kind: "bug" | "idea";
  text: string;
  page: string | null;
  createdAt: string;
  done: boolean;
  /** Display name of the sender (null when the account was deleted). */
  userName: string | null;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
  banned: boolean;
  createdAt: string;
  /** Campaigns hosted or joined. */
  campaigns: number;
}

export type AdminCampaign = CampaignSummary & { hostName: string };

export const AdminSettingsSchema = z
  .object({
    versionText: z.string().max(60).nullable(),
    welcome: z.object({ en: z.string().trim().min(1).max(2000), de: z.string().trim().min(1).max(2000) }).strict().nullable(),
    modeWip: z.record(z.string(), z.boolean()),
  })
  .partial()
  .strict();
export interface AdminSettings {
  versionText: string | null;
  welcome: { en: string; de: string } | null;
  modeWip: Record<string, boolean>;
}

export interface AdminModeInfo {
  id: string;
  /** Null when the mode folder does not load. */
  name: { en: string; de: string } | null;
  wip: boolean;
  errors: { file: string; line?: number; path?: string; message: string }[];
}

export interface Friend {
  id: string;
  displayName: string;
}
/** Add a friend by display name, or by e-mail when several players share the name. */
export const AddFriendSchema = z.union([z.object({ name: z.string().trim().min(1).max(40) }).strict(), z.object({ email: z.string().trim().email().max(200) }).strict()]);
export type AddFriendInput = z.infer<typeof AddFriendSchema>;
export interface Invitation {
  id: string;
  campaignId: string;
  campaignName: string;
  hostName: string;
  inviteCode: string;
  createdAt: string;
}
export const InviteFriendSchema = z.object({ userId: z.string().min(1).max(60) }).strict();
