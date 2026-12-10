import type { FastifyInstance } from "fastify";
import { AddFriendSchema, InviteFriendSchema, type Friend, type Invitation } from "@warforge/shared";
import type { AppDeps } from "../app.js";
import { newId } from "../auth/sessions.js";
import { members, settingsOf, type CampaignRow } from "../campaigns/repo.js";
import { HttpError } from "../errors.js";
import { requireUser } from "../guards.js";
import { parseBody } from "../validate.js";

/** Friends (a personal contact list) and invitations to campaigns (spec §7 Social). Never exposes e-mail addresses. */
export function registerSocialRoutes(app: FastifyInstance, deps: AppDeps): void {
  const { db } = deps;

  const friendsOf = (userId: string): Friend[] =>
    db
      .all<{ id: string; display_name: string }>("SELECT u.id, u.display_name FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ? ORDER BY u.display_name COLLATE NOCASE", userId)
      .map((r) => ({ id: r.id, displayName: r.display_name }));

  app.get("/friends", async (req) => friendsOf(requireUser(req).id));

  app.post("/friends", async (req): Promise<Friend> => {
    const user = requireUser(req);
    const body = parseBody(AddFriendSchema, req.body);
    const found =
      "email" in body
        ? db.all<{ id: string; display_name: string }>("SELECT id, display_name FROM users WHERE email = ? AND banned = 0", body.email.toLowerCase())
        : db.all<{ id: string; display_name: string }>("SELECT id, display_name FROM users WHERE display_name = ? COLLATE NOCASE AND banned = 0", body.name);
    if (found.length === 0) throw new HttpError(404, "NO_SUCH_USER", "No player with this name");
    if (found.length > 1) throw new HttpError(409, "AMBIGUOUS_NAME", "Several players have this name; add them by e-mail");
    const friend = found[0]!;
    if (friend.id === user.id) throw new HttpError(400, "SELF", "That is you");
    db.run("INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)", user.id, friend.id, new Date().toISOString());
    return { id: friend.id, displayName: friend.display_name };
  });

  app.delete<{ Params: { id: string } }>("/friends/:id", async (req, reply) => {
    const user = requireUser(req);
    db.run("DELETE FROM friends WHERE user_id = ? AND friend_id = ?", user.id, req.params.id);
    return reply.code(204).send();
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/invite", async (req) => {
    const user = requireUser(req);
    const body = parseBody(InviteFriendSchema, req.body);
    const row = db.get<CampaignRow>("SELECT * FROM campaigns WHERE id = ?", req.params.id);
    if (!row) throw new HttpError(404, "NOT_FOUND", "Campaign not found");
    if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host invites");
    if (!db.get("SELECT 1 AS x FROM friends WHERE user_id = ? AND friend_id = ?", user.id, body.userId)) throw new HttpError(400, "NOT_A_FRIEND", "Add this player as a friend first");
    if (row.status !== "setup") throw new HttpError(409, "NOT_IN_SETUP", "The campaign has already started");
    const ms = members(db, row.id);
    if (ms.some((m) => m.userId === body.userId)) throw new HttpError(409, "ALREADY_MEMBER", "Already in this campaign");
    if (ms.length >= settingsOf(row).playerCount) throw new HttpError(409, "CAMPAIGN_FULL", "This campaign is full");
    db.run("INSERT OR IGNORE INTO invitations (id, campaign_id, from_user_id, to_user_id, created_at) VALUES (?, ?, ?, ?, ?)", newId(), row.id, user.id, body.userId, new Date().toISOString());
    return { ok: true };
  });

  app.get("/invitations", async (req): Promise<Invitation[]> => {
    const user = requireUser(req);
    return db
      .all<{ id: string; campaign_id: string; name: string; host_name: string; invite_code: string; created_at: string }>(
        "SELECT i.id, i.campaign_id, c.name, u.display_name AS host_name, c.invite_code, i.created_at FROM invitations i JOIN campaigns c ON c.id = i.campaign_id JOIN users u ON u.id = c.host_user_id WHERE i.to_user_id = ? AND c.status = 'setup' ORDER BY i.created_at DESC",
        user.id,
      )
      .map((r) => ({ id: r.id, campaignId: r.campaign_id, campaignName: r.name, hostName: r.host_name, inviteCode: r.invite_code, createdAt: r.created_at }));
  });

  app.delete<{ Params: { id: string } }>("/invitations/:id", async (req, reply) => {
    const user = requireUser(req);
    if (db.run("DELETE FROM invitations WHERE id = ? AND to_user_id = ?", req.params.id, user.id).changes === 0) throw new HttpError(404, "NOT_FOUND", "No such invitation");
    return reply.code(204).send();
  });
}
