import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CONTENT } from "@warforge/shared";
import { seedContent } from "../src/content/store.js";
import { auth, makeTestApp, register, registerAdmin, type TestApp } from "./helpers.js";

let t: TestApp;
let admin: string, user: string;
beforeEach(async () => {
  t = await makeTestApp();
  admin = (await registerAdmin(t)).token;
  user = (await register(t.app, "user@example.com")).body.token;
});
afterEach(async () => { await t.close(); });

const content = async (token?: string) => (await t.app.inject({ method: "GET", url: "/api/v1/content", headers: token ? auth(token) : {} })).json();
const put = (token: string, kind: string, item: { id: string } & Record<string, unknown>) => t.app.inject({ method: "PUT", url: `/api/v1/admin/content/${kind}/${item.id}`, headers: auth(token), payload: item });
const del = (token: string, kind: string, id: string) => t.app.inject({ method: "DELETE", url: `/api/v1/admin/content/${kind}/${id}`, headers: auth(token) });

describe("content", () => {
  it("a new server holds the default Field Manual", async () => {
    const c = await content();
    expect(c.handbook.map((e: { id: string }) => e.id)).toEqual(DEFAULT_CONTENT.handbook.map((e) => e.id));
    expect(c.notes[0].version).toBe("0.10.0");
    expect(c.handbook.map((e: { id: string }) => e.id)).toContain("embassies");
    expect(c.roadmap.find((r: { id: string }) => r.id === "embassies")).toMatchObject({ status: "done", target: "0.7" });
    expect(c.tutorials.length).toBe(DEFAULT_CONTENT.tutorials.length);
    expect(c.announcements).toEqual([]);
    expect(c.versionText).toBeNull();
  });

  it("admins change and delete entries; users may not", async () => {
    const entry = { ...DEFAULT_CONTENT.handbook[0]!, question: { en: "How does a round go?", de: "Wie geht eine Runde?" } };
    expect((await put(user, "handbook", entry)).statusCode).toBe(403);
    expect((await put(user, "handbook", entry)).json().error.code).toBe("ADMIN_ONLY");
    expect((await put(admin, "handbook", entry)).statusCode).toBe(200);
    expect((await content()).handbook[0].question.en).toBe("How does a round go?");
    expect((await put(admin, "handbook", { ...entry, id: "other" })).statusCode).toBe(200);
    const mismatch = await t.app.inject({ method: "PUT", url: "/api/v1/admin/content/handbook/rounds", headers: auth(admin), payload: { ...entry, id: "else" } });
    expect(mismatch.statusCode).toBe(400);
    expect((await put(admin, "handbook", { ...entry, answer: { en: "", de: "x" } })).statusCode).toBe(400);
    expect((await del(admin, "handbook", "rounds")).statusCode).toBe(204);
    expect((await content()).handbook.some((e: { id: string }) => e.id === "rounds")).toBe(false);
    expect((await put(admin, "dragons", entry)).statusCode).toBe(404);
  });

  it("shows active announcements to their audience only", async () => {
    const base = { text: { en: "Server update tonight", de: "Server-Update heute Nacht" }, createdAt: "2026-12-10T10:00:00.000Z" };
    await put(admin, "announcements", { id: "a1", ...base, audience: "all", active: true });
    await put(admin, "announcements", { id: "a2", ...base, audience: "admins", active: true });
    await put(admin, "announcements", { id: "a3", ...base, audience: "all", active: false });
    expect((await content(user)).announcements.map((a: { id: string }) => a.id)).toEqual(["a1"]);
    expect((await content()).announcements.map((a: { id: string }) => a.id)).toEqual(["a1"]);
    expect((await content(admin)).announcements.map((a: { id: string }) => a.id).sort()).toEqual(["a1", "a2"]);
  });

  it("keeps deleted defaults deleted when it seeds again", async () => {
    await del(admin, "roadmap", "foundation");
    seedContent(t.db);
    expect((await content()).roadmap.some((r: { id: string }) => r.id === "foundation")).toBe(false);
  });

  it("adds new default entries to a server that was set up with an older version", async () => {
    // A 0.5.0 server: content seeded once, no record of which defaults it holds, no 0.6.0 note.
    t.db.run("DELETE FROM content WHERE kind = 'notes' AND id = 'v0-6-0'");
    t.db.run("DELETE FROM settings WHERE key = 'content_defaults'");
    seedContent(t.db);
    expect((await content()).notes[0].version).toBe("0.10.0");
  });

  it("never overwrites what an admin changed, but updates untouched defaults", async () => {
    const edited = { ...DEFAULT_CONTENT.handbook[0]!, question: { en: "Our house rule", de: "Unsere Hausregel" } };
    await put(admin, "handbook", edited);
    // An untouched entry whose default changes in a new version.
    const untouched = DEFAULT_CONTENT.roadmap.find((r) => r.id === "abilities")!;
    const old = { ...untouched, status: "planned" };
    t.db.run("UPDATE content SET json = ? WHERE kind = 'roadmap' AND id = 'abilities'", JSON.stringify(old));
    const record = JSON.parse(t.db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'content_defaults'")!.value) as Record<string, string>;
    record["roadmap:abilities"] = JSON.stringify(old);
    t.db.run("UPDATE settings SET value = ? WHERE key = 'content_defaults'", JSON.stringify(record));
    seedContent(t.db);
    const c = await content();
    expect(c.handbook[0].question.en).toBe("Our house rule");
    expect(c.roadmap.find((r: { id: string }) => r.id === "abilities").status).toBe("done");
  });

  it("answers a registration with the admin's welcome message", async () => {
    t.db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('welcome', ?)", JSON.stringify({ en: "Welcome, commander!", de: "Willkommen, Feldherr!" }));
    const r = await register(t.app, "new@example.com");
    expect((r.body as unknown as { welcome: unknown }).welcome).toEqual({ en: "Welcome, commander!", de: "Willkommen, Feldherr!" });
  });
});

describe("admin content lists", () => {
  it("lists every announcement for the admin, inactive ones too", async () => {
    const base = { text: { en: "Old news", de: "Alte Nachricht" }, createdAt: "2026-12-10T10:00:00.000Z", audience: "all" };
    await put(admin, "announcements", { id: "old", ...base, active: false });
    expect((await t.app.inject({ method: "GET", url: "/api/v1/admin/content/announcements", headers: auth(admin) })).json().map((a: { id: string }) => a.id)).toEqual(["old"]);
    expect((await t.app.inject({ method: "GET", url: "/api/v1/admin/content/announcements", headers: auth(user) })).statusCode).toBe(403);
  });
});
