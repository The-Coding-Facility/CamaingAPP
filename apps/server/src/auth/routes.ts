import type { FastifyInstance, FastifyRequest } from "fastify";
import { LoginSchema, RegisterSchema, ResetConfirmSchema, ResetRequestSchema, type AuthResponse } from "@warforge/shared";
import type { AppDeps } from "../app.js";
import { HttpError } from "../errors.js";
import { parseBody } from "../validate.js";
import { welcomeMessage } from "../content/store.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { createSession, deleteSession, newId, newToken, sha256, toUserDto } from "./sessions.js";

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;

export function registerAuthRoutes(app: FastifyInstance, deps: AppDeps): void {
  const { db, config, mail } = deps;
  const failures = new Map<string, number[]>();
  const keyOf = (req: FastifyRequest, email: string) => `${email}|${req.ip}`;
  const recent = (key: string) => (failures.get(key) ?? []).filter((t) => Date.now() - t < WINDOW_MS);

  app.post("/auth/register", async (req): Promise<AuthResponse> => {
    const body = parseBody(RegisterSchema, req.body);
    if (db.get("SELECT id FROM users WHERE email = ?", body.email)) throw new HttpError(409, "EMAIL_TAKEN", "An account with this e-mail exists");
    const id = newId();
    db.run(
      "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, 'user', ?)",
      id, body.email, await hashPassword(body.password), body.displayName, new Date().toISOString(),
    );
    const token = createSession(db, id, config.security.sessionDays);
    return { token, user: { id, email: body.email, displayName: body.displayName, role: "user" }, welcome: welcomeMessage(db) };
  });

  app.post("/auth/login", async (req): Promise<AuthResponse> => {
    const body = parseBody(LoginSchema, req.body);
    const key = keyOf(req, body.email);
    if (recent(key).length >= MAX_FAILURES) throw new HttpError(429, "TOO_MANY_ATTEMPTS", "Too many failed logins, try again later");
    const row = db.get<{ id: string; email: string; display_name: string; role: "admin" | "user"; banned: number; password_hash: string }>(
      "SELECT * FROM users WHERE email = ?", body.email,
    );
    if (!row || !(await verifyPassword(body.password, row.password_hash))) {
      failures.set(key, [...recent(key), Date.now()]);
      throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail or password is wrong");
    }
    if (row.banned) throw new HttpError(403, "BANNED", "This account is banned");
    failures.delete(key);
    return { token: createSession(db, row.id, config.security.sessionDays), user: toUserDto(row) };
  });

  app.post("/auth/logout", async (req, reply) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    if (token) deleteSession(db, token);
    return reply.code(204).send();
  });

  app.get("/me", async (req) => {
    if (!req.user) throw new HttpError(401, "UNAUTHORIZED", "Please log in");
    return req.user;
  });

  app.post("/auth/password-reset/request", async (req, reply) => {
    const body = parseBody(ResetRequestSchema, req.body);
    const user = db.get<{ id: string }>("SELECT id FROM users WHERE email = ?", body.email);
    if (user && mail.enabled) {
      const token = newToken();
      db.run("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha256(token), user.id, new Date(Date.now() + 3600_000).toISOString());
      const link = `${config.server.publicUrl.replace(/\/$/, "")}/#/reset?token=${token}`;
      await mail.send(body.email, "War-Forge password reset", `Someone asked to reset your War-Forge password.\n\nOpen this link within one hour to choose a new one:\n${link}\n\nIf this was not you, ignore this mail.`);
    }
    return reply.code(204).send();
  });

  app.post("/auth/password-reset/confirm", async (req, reply) => {
    const body = parseBody(ResetConfirmSchema, req.body);
    const row = db.get<{ user_id: string; expires_at: string }>("SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?", sha256(body.token));
    if (!row || row.expires_at < new Date().toISOString()) throw new HttpError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or expired");
    const hash = await hashPassword(body.password);
    db.transaction(() => {
      db.run("UPDATE users SET password_hash = ? WHERE id = ?", hash, row.user_id);
      db.run("DELETE FROM password_resets WHERE user_id = ?", row.user_id);
      db.run("DELETE FROM sessions WHERE user_id = ?", row.user_id);
    });
    return reply.code(204).send();
  });
}
