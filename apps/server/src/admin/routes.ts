import type { FastifyInstance } from "fastify";
import { modeSummary } from "@warforge/engine";
import { AdminSettingsSchema, FeedbackSchema, type AdminCampaign, type AdminModeInfo, type AdminSettings, type AdminUser, type FeedbackItem } from "@warforge/shared";
import type { AppDeps } from "../app.js";
import { summary, type CampaignRow } from "../campaigns/repo.js";
import { getSetting, setSetting } from "../content/store.js";
import { HttpError } from "../errors.js";
import { requireAdmin, requireUser } from "../guards.js";
import { newId } from "../auth/sessions.js";
import { createRateLimit } from "../rate-limit.js";
import { parseBody } from "../validate.js";

/** Work-in-progress flags the admin set per mode id (they override the mode file). */
export const modeWip = (deps: AppDeps) => getSetting<Record<string, boolean>>(deps.db, "mode_wip") ?? {};

/** Command (spec §7): users, campaigns, ideas & bugs, administration. Feedback is sent by everyone. */
export function registerAdminRoutes(app: FastifyInstance, deps: AppDeps): void {
  const { db, modes } = deps;
  const feedbackLimit = createRateLimit(10, 60 * 60_000);

  app.post("/feedback", async (req) => {
    const user = requireUser(req);
    const body = parseBody(FeedbackSchema, req.body);
    if (!feedbackLimit.take(user.id)) throw new HttpError(429, "TOO_MANY_MESSAGES", "Ten messages an hour at most, try again later");
    db.run("INSERT INTO feedback (id, user_id, kind, text, page, created_at, done) VALUES (?, ?, ?, ?, ?, ?, 0)", newId(), user.id, body.kind, body.text, body.page ?? null, new Date().toISOString());
    return { ok: true };
  });

  app.get("/admin/users", async (req): Promise<AdminUser[]> => {
    requireAdmin(req);
    return db
      .all<{ id: string; email: string; display_name: string; role: "admin" | "user"; banned: number; created_at: string; campaigns: number }>(
        "SELECT u.id, u.email, u.display_name, u.role, u.banned, u.created_at, (SELECT COUNT(*) FROM campaigns c WHERE c.host_user_id = u.id) + (SELECT COUNT(*) FROM memberships m JOIN campaigns c ON c.id = m.campaign_id WHERE m.user_id = u.id AND c.host_user_id <> u.id) AS campaigns FROM users u ORDER BY u.created_at",
      )
      .map((r) => ({ id: r.id, email: r.email, displayName: r.display_name, role: r.role, banned: r.banned === 1, createdAt: r.created_at, campaigns: r.campaigns }));
  });

  const target = (id: string, adminId: string) => {
    if (!db.get("SELECT id FROM users WHERE id = ?", id)) throw new HttpError(404, "NOT_FOUND", "No such user");
    if (id === adminId) throw new HttpError(400, "SELF", "Not on your own account");
  };
  app.post<{ Params: { id: string } }>("/admin/users/:id/ban", async (req) => {
    const admin = requireAdmin(req);
    target(req.params.id, admin.id);
    db.transaction(() => {
      db.run("UPDATE users SET banned = 1 WHERE id = ?", req.params.id);
      db.run("DELETE FROM sessions WHERE user_id = ?", req.params.id);
    });
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/admin/users/:id/unban", async (req) => {
    const admin = requireAdmin(req);
    target(req.params.id, admin.id);
    db.run("UPDATE users SET banned = 0 WHERE id = ?", req.params.id);
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>("/admin/users/:id/kick", async (req) => {
    const admin = requireAdmin(req);
    target(req.params.id, admin.id);
    db.run("DELETE FROM sessions WHERE user_id = ?", req.params.id);
    return { ok: true };
  });

  app.get("/admin/campaigns", async (req): Promise<AdminCampaign[]> => {
    const admin = requireAdmin(req);
    return db
      .all<CampaignRow & { host_name: string }>("SELECT c.*, u.display_name AS host_name FROM campaigns c JOIN users u ON u.id = c.host_user_id ORDER BY c.updated_at DESC")
      .map((r) => ({ ...summary(db, r, admin.id), hostName: r.host_name }));
  });
  app.post<{ Params: { id: string } }>("/admin/campaigns/:id/archive", async (req) => {
    const admin = requireAdmin(req);
    if (db.run("UPDATE campaigns SET status = 'archived', updated_at = ? WHERE id = ?", new Date().toISOString(), req.params.id).changes === 0) throw new HttpError(404, "NOT_FOUND", "Campaign not found");
    return summary(db, db.get<CampaignRow>("SELECT * FROM campaigns WHERE id = ?", req.params.id)!, admin.id);
  });
  app.delete<{ Params: { id: string } }>("/admin/campaigns/:id", async (req, reply) => {
    requireAdmin(req);
    if (db.run("DELETE FROM campaigns WHERE id = ?", req.params.id).changes === 0) throw new HttpError(404, "NOT_FOUND", "Campaign not found");
    return reply.code(204).send();
  });

  app.get("/admin/feedback", async (req): Promise<FeedbackItem[]> => {
    requireAdmin(req);
    return db
      .all<{ id: string; kind: "bug" | "idea"; text: string; page: string | null; created_at: string; done: number; user_name: string | null }>(
        "SELECT f.id, f.kind, f.text, f.page, f.created_at, f.done, u.display_name AS user_name FROM feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC",
      )
      .map((r) => ({ id: r.id, kind: r.kind, text: r.text, page: r.page, createdAt: r.created_at, done: r.done === 1, userName: r.user_name }));
  });
  app.post<{ Params: { id: string } }>("/admin/feedback/:id/done", async (req) => {
    requireAdmin(req);
    const done = (req.body as { done?: unknown } | undefined)?.done !== false;
    if (db.run("UPDATE feedback SET done = ? WHERE id = ?", done ? 1 : 0, req.params.id).changes === 0) throw new HttpError(404, "NOT_FOUND", "No such entry");
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/admin/feedback/:id", async (req, reply) => {
    requireAdmin(req);
    if (db.run("DELETE FROM feedback WHERE id = ?", req.params.id).changes === 0) throw new HttpError(404, "NOT_FOUND", "No such entry");
    return reply.code(204).send();
  });

  const settings = (): AdminSettings => ({ versionText: getSetting<string>(db, "version_text"), welcome: getSetting(db, "welcome"), modeWip: modeWip(deps) });
  app.get("/admin/settings", async (req) => {
    requireAdmin(req);
    return settings();
  });
  app.put("/admin/settings", async (req) => {
    requireAdmin(req);
    const body = parseBody(AdminSettingsSchema, req.body);
    if (body.versionText !== undefined) setSetting(db, "version_text", body.versionText?.trim() || null);
    if (body.welcome !== undefined) setSetting(db, "welcome", body.welcome);
    if (body.modeWip !== undefined) setSetting(db, "mode_wip", body.modeWip);
    return settings();
  });

  app.get("/admin/modes", async (req): Promise<AdminModeInfo[]> => {
    requireAdmin(req);
    const wip = modeWip(deps);
    const errors = modes.errors();
    const valid = modes.list().map((m) => {
      const s = modeSummary(m.data, m.id);
      return { id: s.id, name: s.name, wip: wip[s.base!] ?? s.wip, errors: errors[s.id] ?? [] };
    });
    const broken = Object.entries(errors)
      .filter(([folder, list]) => list.length > 0 && !valid.some((v) => v.id === folder))
      .map(([folder, list]) => ({ id: folder, name: null, wip: false, errors: list }));
    return [...valid, ...broken];
  });
}
