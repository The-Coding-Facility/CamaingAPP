import type { Command, HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type {
  AddFriendInput, AdminCampaign, AdminModeInfo, AdminSettings, AdminUser, CampaignDetail, CampaignSettings, CampaignSummary, ContentDto, ContentItem, ContentKind,
  FeedbackInput, FeedbackItem, Friend, Invitation, InvitePreview, ModeSummary, Text2, UserDto,
} from "@warforge/shared";

export type User = UserDto;

/** Command (spec §7): admin-only calls; null for non-servers. */
export interface AdminApi {
  users(): Promise<AdminUser[]>;
  ban(userId: string): Promise<void>;
  unban(userId: string): Promise<void>;
  kick(userId: string): Promise<void>;
  campaigns(): Promise<AdminCampaign[]>;
  archiveCampaign(id: string): Promise<void>;
  deleteCampaign(id: string): Promise<void>;
  feedback(): Promise<FeedbackItem[]>;
  setFeedbackDone(id: string, done: boolean): Promise<void>;
  deleteFeedback(id: string): Promise<void>;
  settings(): Promise<AdminSettings>;
  saveSettings(patch: Partial<AdminSettings>): Promise<AdminSettings>;
  modes(): Promise<AdminModeInfo[]>;
  /** Every item of a kind, inactive announcements included. */
  listContent<K extends ContentKind>(kind: K): Promise<ContentItem<K>[]>;
  saveContent<K extends ContentKind>(kind: K, item: ContentItem<K>): Promise<void>;
  deleteContent(kind: ContentKind, id: string): Promise<void>;
}

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}

export interface LocalPlayerInput {
  name: string;
  factionId: string;
  color: string;
  /** Pass & Play: an optional 4-digit PIN that guards this player's turn. */
  pin?: string;
}

export interface CreateCampaignInput {
  name: string;
  modeId: string;
  settings: CampaignSettings;
  /** Test mode only: the players sitting at this device (2–8). The campaign starts right away. */
  localPlayers?: LocalPlayerInput[];
  /** Test mode: players take turns on one device instead of switching views freely. */
  passAndPlay?: boolean;
}

export interface JoinCampaignInput {
  inviteCode: string;
  factionId: string;
  color: string;
}

/** Error from the server or the local engine, with a stable machine code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Everything the screens need; implemented by the server client and by the offline Test mode. */
export interface Backend {
  kind: "remote" | "local";
  me(): Promise<User | null>;
  /** The new account, with the admin's welcome message if there is one. */
  register(input: RegisterInput): Promise<User & { welcome?: Text2 | null }>;
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  requestReset(email: string): Promise<void>;
  /** Sets a new password with the token from the reset e-mail. */
  confirmReset(token: string, password: string): Promise<void>;
  listModes(): Promise<ModeSummary[]>;
  listCampaigns(): Promise<{ hosted: CampaignSummary[]; joined: CampaignSummary[] }>;
  getCampaign(id: string): Promise<CampaignDetail>;
  createCampaign(input: CreateCampaignInput): Promise<CampaignSummary>;
  /** Pass & Play (Test mode): whether `pin` opens this player's turn; true for players without a PIN. */
  checkPin?(campaignId: string, playerId: string, pin: string): Promise<boolean>;
  /** Looks up an invite code: campaign name plus taken factions and colors. */
  previewInvite(code: string): Promise<InvitePreview>;
  joinCampaign(input: JoinCampaignInput): Promise<CampaignSummary>;
  startCampaign(id: string, expectedRound: number): Promise<void>;
  /** `viewAs`: "player" = the host's own seat (remote); a player id (local Pass&Play / Test mode). */
  getView(id: string, viewAs?: string): Promise<PlayerView>;
  /** The game data the campaign was created with (terrain, resources, rules). */
  getModeData(id: string): Promise<ModeData>;
  sendCommand(id: string, command: Command, expectedRound: number, actAs?: string): Promise<PlayerView>;
  /** Host-only actions (battle decisions, dice for anyone, roster edits). Returns the host's view. */
  sendHostCommand(id: string, command: HostCommand, expectedRound: number): Promise<PlayerView>;
  nextRound(id: string, expectedRound: number): Promise<void>;
  /** The member's own e-mail notifications (server campaigns only). */
  setEmailNotifications(id: string, on: boolean): Promise<CampaignDetail>;
  archiveCampaign(id: string): Promise<void>;
  deleteCampaign(id: string): Promise<void>;
  /** Field Manual, tutorials, announcements and the version text. */
  getContent(): Promise<ContentDto>;
  sendFeedback(input: FeedbackInput): Promise<void>;
  friends(): Promise<Friend[]>;
  addFriend(by: AddFriendInput): Promise<Friend>;
  removeFriend(id: string): Promise<void>;
  invitations(): Promise<Invitation[]>;
  dismissInvitation(id: string): Promise<void>;
  /** Host: invite a friend to a campaign that is still being set up. */
  inviteFriend(campaignId: string, userId: string): Promise<void>;
  /** Admin calls (servers only, for admins); null otherwise. */
  admin: AdminApi | null;
  /** Calls `cb` whenever the campaign changes. Returns an unsubscribe function. */
  subscribe(id: string, cb: () => void): () => void;
}
