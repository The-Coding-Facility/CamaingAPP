import type { Command, HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings, CampaignSummary, InvitePreview, ModeSummary, UserDto } from "@warforge/shared";

export type User = UserDto;

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}

export interface LocalPlayerInput {
  name: string;
  factionId: string;
  color: string;
}

export interface CreateCampaignInput {
  name: string;
  modeId: string;
  settings: CampaignSettings;
  /** Test mode only: the players sitting at this device (2–8). The campaign starts right away. */
  localPlayers?: LocalPlayerInput[];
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
  register(input: RegisterInput): Promise<User>;
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  requestReset(email: string): Promise<void>;
  /** Sets a new password with the token from the reset e-mail. */
  confirmReset(token: string, password: string): Promise<void>;
  listModes(): Promise<ModeSummary[]>;
  listCampaigns(): Promise<{ hosted: CampaignSummary[]; joined: CampaignSummary[] }>;
  getCampaign(id: string): Promise<CampaignDetail>;
  createCampaign(input: CreateCampaignInput): Promise<CampaignSummary>;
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
  /** Calls `cb` whenever the campaign changes. Returns an unsubscribe function. */
  subscribe(id: string, cb: () => void): () => void;
}
