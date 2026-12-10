import type { ModeData } from "@warforge/modes";
import type { GameState } from "@warforge/engine";
import type { CampaignDetail, CampaignMember, CampaignSettings, CampaignStatus, CampaignSummary } from "@warforge/shared";
import type { Db } from "../db.js";

export interface CampaignRow {
  id: string;
  name: string;
  mode_id: string;
  host_user_id: string;
  status: CampaignStatus;
  invite_code: string;
  settings_json: string;
  mode_snapshot_json: string;
  state_json: string | null;
  round: number;
  created_at: string;
  updated_at: string;
}

export const settingsOf = (row: CampaignRow) => JSON.parse(row.settings_json) as CampaignSettings;
export const modeOf = (row: CampaignRow) => JSON.parse(row.mode_snapshot_json) as ModeData;
export const stateOf = (row: CampaignRow) => (row.state_json ? (JSON.parse(row.state_json) as GameState) : null);

export function members(db: Db, campaignId: string): CampaignMember[] {
  return db
    .all<{ user_id: string; display_name: string; player_id: string; faction_id: string; color: string }>(
      "SELECT m.user_id, u.display_name, m.player_id, m.faction_id, m.color FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.campaign_id = ? ORDER BY m.joined_at",
      campaignId,
    )
    .map((m) => ({ userId: m.user_id, displayName: m.display_name, playerId: m.player_id, factionId: m.faction_id, color: m.color }));
}

export function summary(db: Db, row: CampaignRow, userId: string): CampaignSummary {
  const s = settingsOf(row);
  return {
    id: row.id,
    name: row.name,
    modeId: row.mode_id,
    status: row.status,
    round: row.round,
    playerCount: s.playerCount,
    joinedCount: members(db, row.id).length,
    isHost: row.host_user_id === userId,
    createdAt: row.created_at,
  };
}

export function detail(db: Db, row: CampaignRow, userId: string): CampaignDetail {
  const ms = members(db, row.id);
  const isHost = row.host_user_id === userId;
  return {
    ...summary(db, row, userId),
    settings: settingsOf(row),
    members: ms,
    myPlayerId: ms.find((m) => m.userId === userId)?.playerId ?? null,
    ...(isHost ? { inviteCode: row.invite_code } : {}),
    ...(ms.some((m) => m.userId === userId) ? { emailNotifications: emailWanted(db, row.id, userId) } : {}),
  };
}

export function emailWanted(db: Db, campaignId: string, userId: string): boolean {
  return (db.get<{ e: number }>("SELECT email_notifications AS e FROM memberships WHERE campaign_id = ? AND user_id = ?", campaignId, userId)?.e ?? 0) === 1;
}

/** Members who want e-mail notifications, with their address and player id. */
export function mailMembers(db: Db, campaignId: string): { email: string; playerId: string; name: string }[] {
  return db.all<{ email: string; player_id: string; display_name: string }>(
    "SELECT u.email, m.player_id, u.display_name FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.campaign_id = ? AND m.email_notifications = 1",
    campaignId,
  ).map((r) => ({ email: r.email, playerId: r.player_id, name: r.display_name }));
}
