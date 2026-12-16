import { advanceWithoutHost, applyFactionConfig, createGame, encodeMapKey, endRound, applyCommand, applyHostCommand, modeSummary, projectFor, readyToAdvance, RuleError, SOCIAL_COMMANDS, type GameState } from "@warforge/engine";
import { isCurrentModeFormat } from "@warforge/modes";
import { HostCommandBodySchema, CommandBodySchema, CreateCampaignSchema, EmailNotificationsSchema, ExpectedRoundSchema, JoinCampaignSchema, type InvitePreview } from "@warforge/shared";
import { randomInt } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AppDeps } from "../app.js";
import { newId } from "../auth/sessions.js";
import { HttpError } from "../errors.js";
import { KeyedMutex } from "../mutex.js";
import { parseBody } from "../validate.js";
import type { Hub } from "../ws.js";
import { newInviteCode, newPlayerId } from "./invite.js";
import { mailChanges } from "./notify.js";
import { modeWip } from "../admin/routes.js";
import { createRateLimit } from "../rate-limit.js";
import { detail, members, modeOf, settingsOf, stateOf, summary, type CampaignRow } from "./repo.js";


export function registerCampaignRoutes(app: FastifyInstance, deps: AppDeps, hub: Hub): void {
  const { db, modes } = deps;
  // Invite codes are short: limit how many a user may try (previews and joins), 30 per 10 minutes.
  const inviteLimit = createRateLimit(30, 10 * 60_000);
  const lookupAllowed = (userId: string) => {
    if (!inviteLimit.take(userId)) throw new HttpError(429, "TOO_MANY_LOOKUPS", "Too many invite codes tried, wait a few minutes");
  };
  const lock = new KeyedMutex();

  const requireUser = (req: FastifyRequest) => {
    if (!req.user) throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    return req.user;
  };
  const load = (id: string) => {
    const row = db.get<CampaignRow>("SELECT * FROM campaigns WHERE id = ?", id);
    if (!row) throw new HttpError(404, "NOT_FOUND", "Campaign not found");
    return row;
  };
  const access = (row: CampaignRow, userId: string, adminMayLook = false) => {
    const me = members(db, row.id).find((m) => m.userId === userId);
    const isHost = row.host_user_id === userId;
    // Admins may open any campaign read-only (Command → Campaigns); they see it as the host does.
    const admin = adminMayLook && !isHost && !me && db.get<{ role: string }>("SELECT role FROM users WHERE id = ?", userId)?.role === "admin";
    if (!isHost && !me && !admin) throw new HttpError(403, "FORBIDDEN", "You are not part of this campaign");
    return { isHost, playerId: me?.playerId ?? null, admin };
  };
  const save = (row: CampaignRow, state: GameState, snapshot: boolean, before: GameState | null = null) => {
    const now = new Date().toISOString();
    // A victory ends the campaign; the host's setting changes live in the state.
    if (state.phase === "ended" && row.status === "active") row.status = "ended";
    db.transaction(() => {
      db.run("UPDATE campaigns SET state_json = ?, round = ?, status = ?, settings_json = ?, updated_at = ? WHERE id = ?", JSON.stringify(state), state.round, row.status, JSON.stringify({ ...settingsOf(row), ...state.settings }), now, row.id);
      if (snapshot) db.run("INSERT OR REPLACE INTO round_snapshots (campaign_id, round, state_json, created_at) VALUES (?, ?, ?, ?)", row.id, state.round, JSON.stringify(state), now);
    });
    mailChanges(db, deps.mail, row, before, state, deps.config.server.publicUrl);
  };
  /** The campaign's mode snapshot; one saved by an older app version is replaced with the current mode files. */
  const modeFor = (row: CampaignRow) => {
    const snapshot = modeOf(row);
    if (isCurrentModeFormat(snapshot)) return snapshot;
    const files = modes.get(row.mode_id);
    if (!files) throw new HttpError(409, "MODE_MISSING", "The game mode of this campaign is no longer installed");
    // 0.12.0: the campaign's created factions are part of its mode.
    const current = applyFactionConfig(files, settingsOf(row).factionConfig);
    db.run("UPDATE campaigns SET mode_snapshot_json = ? WHERE id = ?", JSON.stringify(current), row.id);
    return current;
  };
  const notify = (row: CampaignRow, round: number) =>
    hub.notify([row.host_user_id, ...members(db, row.id).map((m) => m.userId)], { type: "campaign-updated", campaignId: row.id, round });
  const checkRound = (row: CampaignRow, expected: number) => {
    if (row.round !== expected) throw new HttpError(409, "STALE_ROUND", `The campaign is in round ${row.round}`);
  };
  const ruleErrors = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (e) {
      if (e instanceof RuleError) throw new HttpError(422, e.code, e.message);
      throw e;
    }
  };

  app.get("/modes", async (req) => {
    requireUser(req);
    const wip = modeWip(deps);
    return modes.list().map((m) => {
      const s = modeSummary(m.data, m.id);
      return { ...s, wip: wip[s.base!] ?? s.wip };
    });
  });

  app.post("/campaigns", async (req) => {
    const user = requireUser(req);
    const body = parseBody(CreateCampaignSchema, req.body);
    const files = modes.get(body.modeId);
    if (!files) throw new HttpError(404, "UNKNOWN_MODE", "This game mode does not exist");
    const settings = { ...body.settings };
    const mode = ruleErrors(() => applyFactionConfig(files, settings.factionConfig));
    settings.mapKey = settings.mapKey ? settings.mapKey.toUpperCase() : encodeMapKey({ seed: randomInt(0, 2 ** 32 - 1), ...mode.mapgen.defaults });
    const id = newId();
    const now = new Date().toISOString();
    let code = newInviteCode();
    while (db.get("SELECT id FROM campaigns WHERE invite_code = ?", code)) code = newInviteCode();
    db.run(
      "INSERT INTO campaigns (id, name, mode_id, host_user_id, status, invite_code, settings_json, mode_snapshot_json, state_json, round, created_at, updated_at) VALUES (?, ?, ?, ?, 'setup', ?, ?, ?, NULL, 0, ?, ?)",
      id, body.name, body.modeId, user.id, code, JSON.stringify(settings), JSON.stringify(mode), now, now,
    );
    return summary(db, load(id), user.id);
  });

  app.get("/campaigns", async (req) => {
    const user = requireUser(req);
    const hosted = db.all<CampaignRow>("SELECT * FROM campaigns WHERE host_user_id = ? ORDER BY updated_at DESC", user.id);
    const joined = db.all<CampaignRow>(
      "SELECT c.* FROM campaigns c JOIN memberships m ON m.campaign_id = c.id WHERE m.user_id = ? AND c.host_user_id <> ? ORDER BY c.updated_at DESC",
      user.id, user.id,
    );
    return { hosted: hosted.map((r) => summary(db, r, user.id)), joined: joined.map((r) => summary(db, r, user.id)) };
  });

  app.get<{ Params: { code: string } }>("/campaigns/invite/:code", async (req): Promise<InvitePreview> => {
    const user = requireUser(req);
    lookupAllowed(user.id);
    const row = db.get<CampaignRow>("SELECT * FROM campaigns WHERE invite_code = ?", req.params.code.trim().toUpperCase());
    if (!row) throw new HttpError(404, "UNKNOWN_INVITE", "No campaign with this invite code");
    const ms = members(db, row.id);
    const s = settingsOf(row);
    return {
      id: row.id,
      name: row.name,
      modeId: row.mode_id,
      status: row.status,
      playerCount: s.playerCount,
      joinedCount: ms.length,
      allowDuplicateFactions: s.allowDuplicateFactions,
      takenFactions: [...new Set(ms.map((m) => m.factionId))],
      takenColors: ms.map((m) => m.color.toLowerCase()),
      // 0.12.0: the campaign's own factions (created factions replace the mode's).
      factions: Object.entries(modeFor(row).factions).map(([fid, f]) => ({ id: fid, name: f.name, ...(f.resource ? { resource: f.resource } : {}), ...(f.type ? { type: f.type } : {}), abilities: f.traits.map((x) => x.text) })),
    };
  });

  app.get<{ Params: { id: string } }>("/campaigns/:id", async (req) => {
    const user = requireUser(req);
    const row = load(req.params.id);
    access(row, user.id, true);
    return detail(db, row, user.id);
  });

  app.post("/campaigns/join", async (req) => {
    const user = requireUser(req);
    const body = parseBody(JoinCampaignSchema, req.body);
    lookupAllowed(user.id);
    const found = db.get<CampaignRow>("SELECT * FROM campaigns WHERE invite_code = ?", body.inviteCode);
    if (!found) throw new HttpError(404, "UNKNOWN_INVITE", "No campaign with this invite code");
    return lock.run(found.id, () => {
      const row = load(found.id);
      if (row.status !== "setup") throw new HttpError(409, "ALREADY_STARTED", "This campaign has already started");
      const settings = settingsOf(row);
      const mode = modeFor(row);
      const ms = members(db, row.id);
      if (ms.some((m) => m.userId === user.id)) throw new HttpError(409, "ALREADY_JOINED", "You already joined this campaign");
      if (ms.length >= settings.playerCount) throw new HttpError(409, "CAMPAIGN_FULL", "This campaign is full");
      if (!mode.factions[body.factionId]) throw new HttpError(400, "UNKNOWN_FACTION", "Unknown faction");
      if (!settings.allowDuplicateFactions && ms.some((m) => m.factionId === body.factionId)) throw new HttpError(409, "FACTION_TAKEN", "This faction is taken");
      if (ms.some((m) => m.color.toLowerCase() === body.color)) throw new HttpError(409, "COLOR_TAKEN", "This color is taken");
      let pid = newPlayerId();
      while (ms.some((m) => m.playerId === pid)) pid = newPlayerId();
      db.run("INSERT INTO memberships (campaign_id, user_id, player_id, faction_id, color, joined_at) VALUES (?, ?, ?, ?, ?, ?)", row.id, user.id, pid, body.factionId, body.color, new Date().toISOString());
      db.run("DELETE FROM invitations WHERE campaign_id = ? AND to_user_id = ?", row.id, user.id);
      notify(row, row.round);
      return summary(db, row, user.id);
    });
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/start", async (req) => {
    const user = requireUser(req);
    const body = parseBody(ExpectedRoundSchema, req.body);
    return lock.run(req.params.id, () => {
      const row = load(req.params.id);
      if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host can start the campaign");
      checkRound(row, body.expectedRound);
      if (row.status !== "setup") throw new HttpError(409, "ALREADY_STARTED", "This campaign has already started");
      const ms = members(db, row.id);
      if (ms.length === 0) throw new HttpError(409, "NO_PLAYERS", "Nobody has joined yet");
      const mode = modeFor(row);
      const state = ruleErrors(() =>
        createGame({ mode, settings: settingsOf(row), players: ms.map((m) => ({ id: m.playerId, name: m.displayName, factionId: m.factionId, color: m.color })) }),
      );
      row.status = "active";
      save(row, state, true, null);
      notify(row, state.round);
      return detail(db, load(row.id), user.id);
    });
  });

  app.get<{ Params: { id: string } }>("/campaigns/:id/mode", async (req) => {
    const user = requireUser(req);
    const row = load(req.params.id);
    access(row, user.id, true);
    return modeFor(row);
  });

  app.get<{ Params: { id: string }; Querystring: { as?: string } }>("/campaigns/:id/view", async (req) => {
    const user = requireUser(req);
    const row = load(req.params.id);
    const { isHost, playerId, admin } = access(row, user.id, true);
    const state = stateOf(row);
    if (!state) throw new HttpError(409, "NOT_STARTED", "The campaign has not started yet");
    const viewer = admin || (isHost && !(req.query.as === "player" && playerId)) ? "host" : playerId!;
    return projectFor(state, modeFor(row), viewer);
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/commands", async (req) => {
    const user = requireUser(req);
    const body = parseBody(CommandBodySchema, req.body);
    return lock.run(req.params.id, () => {
      const row = load(req.params.id);
      const { playerId } = access(row, user.id);
      if (!playerId) throw new HttpError(403, "PLAYERS_ONLY", "Only players give orders");
      // After the end only chat and the calendar go on.
      const open = row.status === "active" || (row.status === "ended" && SOCIAL_COMMANDS.has(body.command.type));
      if (!open) throw new HttpError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(row, body.expectedRound);
      const mode = modeFor(row);
      const before = stateOf(row)!;
      let { state } = ruleErrors(() => applyCommand(before, mode, playerId, body.command));
      // Inactive host: the last Ready ends the round (spec §8).
      if (state.settings.inactiveHost && state.phase !== "ended" && readyToAdvance(state)) state = ruleErrors(() => advanceWithoutHost(state, mode)).state;
      save(row, state, state.round !== before.round, before);
      notify(row, state.round);
      return projectFor(state, mode, playerId);
    });
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/host-commands", async (req) => {
    const user = requireUser(req);
    const body = parseBody(HostCommandBodySchema, req.body);
    return lock.run(req.params.id, () => {
      const row = load(req.params.id);
      if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host can do this");
      // After the end the host may still chat and use the calendar.
      const open = row.status === "active" || (row.status === "ended" && SOCIAL_COMMANDS.has(body.command.type));
      if (!open) throw new HttpError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(row, body.expectedRound);
      const mode = modeFor(row);
      const before = stateOf(row)!;
      let { state } = ruleErrors(() => applyHostCommand(before, mode, body.command));
      const cmd = body.command;
      // Turning on the inactive host while everyone is ready ends the round at once (0.10.0).
      const advance = cmd.type === "updateSettings" && state.settings.inactiveHost && state.phase !== "ended" && readyToAdvance(state);
      if (advance) state = ruleErrors(() => advanceWithoutHost(state, mode)).state;
      const removed = cmd.type === "removePlayer" ? members(db, row.id).find((m) => m.playerId === cmd.playerId) : undefined;
      const targets = [row.host_user_id, ...members(db, row.id).map((m) => m.userId)];
      if (removed) db.run("DELETE FROM memberships WHERE campaign_id = ? AND user_id = ?", row.id, removed.userId);
      save(row, state, state.round !== before.round, before);
      if (state.round !== before.round) notify(row, state.round);
      else hub.notify(targets, { type: "campaign-updated", campaignId: row.id, round: state.round });
      return projectFor(state, mode, "host");
    });
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/next-round", async (req) => {
    const user = requireUser(req);
    const body = parseBody(ExpectedRoundSchema, req.body);
    return lock.run(req.params.id, () => {
      const row = load(req.params.id);
      if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host can end the round");
      if (row.status !== "active") throw new HttpError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(row, body.expectedRound);
      const mode = modeFor(row);
      const before = stateOf(row)!;
      const { state } = ruleErrors(() => endRound(before, mode));
      // Only a new round gets a snapshot; a round paused for battles keeps its number.
      save(row, state, state.round !== before.round, before);
      notify(row, state.round);
      return projectFor(state, mode, "host");
    });
  });

  app.put<{ Params: { id: string } }>("/campaigns/:id/notifications", async (req) => {
    const user = requireUser(req);
    const body = parseBody(EmailNotificationsSchema, req.body);
    const row = load(req.params.id);
    if (!members(db, row.id).some((m) => m.userId === user.id)) throw new HttpError(403, "PLAYERS_ONLY", "Only players get e-mail notifications");
    db.run("UPDATE memberships SET email_notifications = ? WHERE campaign_id = ? AND user_id = ?", body.email ? 1 : 0, row.id, user.id);
    return detail(db, load(row.id), user.id);
  });

  app.post<{ Params: { id: string } }>("/campaigns/:id/archive", async (req) => {
    const user = requireUser(req);
    const row = load(req.params.id);
    if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host can archive the campaign");
    db.run("UPDATE campaigns SET status = 'archived', updated_at = ? WHERE id = ?", new Date().toISOString(), row.id);
    return summary(db, load(row.id), user.id);
  });

  app.delete<{ Params: { id: string } }>("/campaigns/:id", async (req, reply) => {
    const user = requireUser(req);
    const row = load(req.params.id);
    if (row.host_user_id !== user.id) throw new HttpError(403, "HOST_ONLY", "Only the host can delete the campaign");
    db.run("DELETE FROM campaigns WHERE id = ?", row.id);
    return reply.code(204).send();
  });

}
