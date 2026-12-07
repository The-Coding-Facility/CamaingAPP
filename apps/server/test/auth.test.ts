import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
beforeEach(async () => { t = await makeTestApp(); });
afterEach(async () => { await t.close(); });

const login = (email: string, password: string) => t.app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password } });

describe("auth", () => {
  it("registers a user and returns a token", async () => {
    const { res, body } = await register(t.app, "anna@example.com");
    expect(res.statusCode).toBe(200);
    expect(body.token.length).toBeGreaterThan(20);
    expect(body.user).toMatchObject({ email: "anna@example.com", displayName: "anna", role: "user" });
  });

  it("refuses a second account with the same e-mail", async () => {
    await register(t.app, "anna@example.com");
    const { res } = await register(t.app, "ANNA@example.com");
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("EMAIL_TAKEN");
  });

  it("validates input", async () => {
    const res = await t.app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email: "x@example.com", password: "short", displayName: "X" } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION");
  });

  it("rejects a wrong password", async () => {
    await register(t.app, "anna@example.com");
    const res = await login("anna@example.com", "wrong password!");
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("INVALID_CREDENTIALS");
  });

  it("returns the current user for a valid token only", async () => {
    const { body } = await register(t.app, "anna@example.com");
    const me = await t.app.inject({ method: "GET", url: "/api/v1/me", headers: auth(body.token) });
    expect(me.statusCode).toBe(200);
    expect(me.json().email).toBe("anna@example.com");
    expect((await t.app.inject({ method: "GET", url: "/api/v1/me" })).statusCode).toBe(401);
  });

  it("invalidates the token on logout", async () => {
    const { body } = await register(t.app, "anna@example.com");
    await t.app.inject({ method: "POST", url: "/api/v1/auth/logout", headers: auth(body.token) });
    expect((await t.app.inject({ method: "GET", url: "/api/v1/me", headers: auth(body.token) })).statusCode).toBe(401);
  });

  it("mails a reset link and lets the user set a new password", async () => {
    await register(t.app, "anna@example.com");
    const req = await t.app.inject({ method: "POST", url: "/api/v1/auth/password-reset/request", payload: { email: "anna@example.com" } });
    expect(req.statusCode).toBe(204);
    expect(t.mail.sent).toHaveLength(1);
    const match = /https:\/\/campaign\.example\.com\/#\/reset\?token=([\w-]+)/.exec(t.mail.sent[0]!.text);
    expect(match).not.toBeNull();
    const confirm = await t.app.inject({ method: "POST", url: "/api/v1/auth/password-reset/confirm", payload: { token: match![1], password: "a brand new secret" } });
    expect(confirm.statusCode).toBe(204);
    expect((await login("anna@example.com", "correct horse battery")).statusCode).toBe(401);
    expect((await login("anna@example.com", "a brand new secret")).statusCode).toBe(200);
  });

  it("answers reset requests for unknown e-mails the same way, without mail", async () => {
    const req = await t.app.inject({ method: "POST", url: "/api/v1/auth/password-reset/request", payload: { email: "nobody@example.com" } });
    expect(req.statusCode).toBe(204);
    expect(t.mail.sent).toHaveLength(0);
  });

  it("locks login after 10 failures", async () => {
    await register(t.app, "anna@example.com");
    for (let i = 0; i < 10; i++) expect((await login("anna@example.com", "wrong password!")).statusCode).toBe(401);
    const res = await login("anna@example.com", "correct horse battery");
    expect(res.statusCode).toBe(429);
  });

  it("stores passwords as scrypt hashes", async () => {
    await register(t.app, "anna@example.com");
    const row = t.db.get<{ password_hash: string }>("SELECT password_hash FROM users WHERE email = ?", "anna@example.com");
    expect(row!.password_hash.startsWith("scrypt$")).toBe(true);
  });

  it("reports health", async () => {
    const res = await t.app.inject({ method: "GET", url: "/api/v1/health" });
    expect(res.json()).toMatchObject({ ok: true });
  });

  it("lets the Android and Windows apps call the API from their own origin", async () => {
    for (const origin of ["https://localhost", "app://warforge"]) {
      const pre = await t.app.inject({ method: "OPTIONS", url: "/api/v1/auth/login", headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type,authorization" } });
      expect(pre.statusCode).toBeLessThan(300);
      expect(pre.headers["access-control-allow-origin"]).toBe(origin);
      expect(String(pre.headers["access-control-allow-headers"]).toLowerCase()).toContain("authorization");
    }
    const res = await t.app.inject({ method: "GET", url: "/api/v1/health", headers: { origin: "https://localhost" } });
    expect(res.headers["access-control-allow-origin"]).toBe("https://localhost");
  });
});
