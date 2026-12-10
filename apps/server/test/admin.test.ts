import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, createCampaign, makeTestApp, register, registerAdmin, type TestApp } from "./helpers.js";

let t: TestApp;
let admin: string, user: string, userId: string;
beforeEach(async () => {
  t = await makeTestApp();
  admin = (await registerAdmin(t)).token;
  const u = await register(t.app, "anna@example.com");
  user = u.body.token;
  userId = u.body.user.id;
});
afterEach(async () => { await t.close(); });

const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, token: string, payload?: unknown) => t.app.inject({ method, url: `/api/v1${url}`, headers: auth(token), ...(payload ? { payload } : {}) });
const login = (email: string) => t.app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: "correct horse battery" } });

describe("admin API", () => {
  it("refuses every admin route to normal users", async () => {
    for (const [m, u] of [["GET", "/admin/users"], ["POST", `/admin/users/${userId}/ban`], ["GET", "/admin/campaigns"], ["GET", "/admin/feedback"], ["GET", "/admin/settings"], ["PUT", "/admin/settings"], ["GET", "/admin/modes"]] as const) {
      const res = await req(m, u, user, m === "PUT" ? {} : undefined);
      expect(res.statusCode, u).toBe(403);
      expect(res.json().error.code).toBe("ADMIN_ONLY");
    }
  });

  it("lists, bans, unbans and kicks users", async () => {
    const users = (await req("GET", "/admin/users", admin)).json();
    expect(users.map((u: { email: string }) => u.email).sort()).toEqual(["admin@example.com", "anna@example.com"]);
    expect(users.find((u: { email: string }) => u.email === "anna@example.com")).toMatchObject({ role: "user", banned: false, campaigns: 0 });
    expect((await req("POST", `/admin/users/${userId}/ban`, admin)).statusCode).toBe(200);
    expect((await req("GET", "/me", user)).statusCode).toBe(401);
    expect((await login("anna@example.com")).json().error.code).toBe("BANNED");
    await req("POST", `/admin/users/${userId}/unban`, admin);
    const fresh = (await login("anna@example.com")).json().token as string;
    expect((await req("POST", `/admin/users/${userId}/kick`, admin)).statusCode).toBe(200);
    expect((await req("GET", "/me", fresh)).statusCode).toBe(401);
    expect((await login("anna@example.com")).statusCode).toBe(200);
    const me = (await req("GET", "/me", admin)).json();
    expect((await req("POST", `/admin/users/${me.id}/ban`, admin)).json().error.code).toBe("SELF");
  });

  it("collects feedback for the admin", async () => {
    expect((await req("POST", "/feedback", user, { kind: "bug", text: "The map flickers.", page: "atlas" })).statusCode).toBe(200);
    expect((await req("POST", "/feedback", user, { kind: "bug", text: "" })).statusCode).toBe(400);
    const list = (await req("GET", "/admin/feedback", admin)).json();
    expect(list).toEqual([expect.objectContaining({ kind: "bug", text: "The map flickers.", page: "atlas", userName: "anna", done: false })]);
    expect(JSON.stringify(list)).not.toContain("anna@example.com");
    await req("POST", `/admin/feedback/${list[0].id}/done`, admin, { done: true });
    expect((await req("GET", "/admin/feedback", admin)).json()[0].done).toBe(true);
    expect((await req("DELETE", `/admin/feedback/${list[0].id}`, admin)).statusCode).toBe(204);
    expect((await req("GET", "/admin/feedback", admin)).json()).toEqual([]);
  });

  it("manages every campaign and may look into it", async () => {
    const a = await createCampaign(t.app, user);
    const b = await createCampaign(t.app, user);
    const list = (await req("GET", "/admin/campaigns", admin)).json();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ hostName: "anna" });
    expect((await req("GET", `/campaigns/${a.id}`, admin)).statusCode).toBe(200);
    expect((await req("GET", `/campaigns/${a.id}/mode`, admin)).statusCode).toBe(200);
    expect((await req("POST", `/campaigns/${a.id}/start`, admin, { expectedRound: 0 })).statusCode).toBe(403);
    expect((await req("POST", `/admin/campaigns/${a.id}/archive`, admin)).json().status).toBe("archived");
    expect((await req("DELETE", `/admin/campaigns/${b.id}`, admin)).statusCode).toBe(204);
    expect((await req("GET", "/admin/campaigns", admin)).json()).toHaveLength(1);
  });

  it("sets the version text, the welcome message and the work-in-progress flag of modes", async () => {
    await req("PUT", "/admin/settings", admin, { versionText: "Winter test", welcome: { en: "Hello", de: "Hallo" }, modeWip: { "crowns-and-blades": true } });
    expect((await req("GET", "/admin/settings", admin)).json()).toEqual({ versionText: "Winter test", welcome: { en: "Hello", de: "Hallo" }, modeWip: { "crowns-and-blades": true } });
    expect((await req("GET", "/content", user)).json().versionText).toBe("Winter test");
    expect((await req("GET", "/modes", user)).json()[0].wip).toBe(true);
    const modes = (await req("GET", "/admin/modes", admin)).json();
    expect(modes[0]).toMatchObject({ id: "crowns-and-blades", wip: true, errors: [] });
    await req("PUT", "/admin/settings", admin, { versionText: null });
    expect((await req("GET", "/content", user)).json().versionText).toBeNull();
  });
});
