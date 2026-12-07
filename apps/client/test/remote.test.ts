import { afterEach, describe, expect, it, vi } from "vitest";
import { checkServer, createRemoteBackend } from "../src/backend/remote.js";

afterEach(() => vi.unstubAllGlobals());

describe("checkServer", () => {
  it("rejects text that is not a URL", async () => {
    expect(await checkServer("not a url")).toEqual({ ok: false, reason: "invalid-url" });
  });

  it("accepts a War-Forge server", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, version: "0.1.0", app: "warforge" }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkServer("https://forge.example.com/")).toEqual({ ok: true, version: "0.1.0" });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://forge.example.com/api/v1/health");
  });

  it("adds https:// when the scheme is missing", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, version: "0.1.0", app: "warforge" })));
    vi.stubGlobal("fetch", fetchMock);
    await checkServer("forge.example.com");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://forge.example.com/api/v1/health");
  });

  it("reports an unreachable server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await checkServer("https://nowhere.example.com")).toEqual({ ok: false, reason: "unreachable" });
  });

  it("reports a site that is not a War-Forge server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html><title>Hi</title>", { headers: { "content-type": "text/html" } })));
    expect(await checkServer("https://example.com")).toEqual({ ok: false, reason: "not-warforge" });
  });
});

describe("remote backend", () => {
  it("sends the bearer token and turns API errors into ApiError", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { code: "STALE_ROUND", message: "The campaign is in round 3" } }), { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    const b = createRemoteBackend("https://forge.example.com", () => "tok", () => undefined);
    await expect(b.nextRound("c1", 2)).rejects.toMatchObject({ status: 409, code: "STALE_ROUND" });
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
  });

  it("asks the server who is logged in at /api/v1/me", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "u1", email: "a@b.c", displayName: "A", role: "user" })));
    vi.stubGlobal("fetch", fetchMock);
    const b = createRemoteBackend("https://forge.example.com", () => "tok", () => undefined);
    expect((await b.me())?.id).toBe("u1");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://forge.example.com/api/v1/me");
  });

  it("stores the token after login", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ token: "new", user: { id: "u1", email: "a@b.c", displayName: "A", role: "user" } }))));
    let saved: string | null = null;
    const b = createRemoteBackend("https://forge.example.com", () => null, (t) => { saved = t; });
    const user = await b.login("a@b.c", "secret123");
    expect(user.displayName).toBe("A");
    expect(saved).toBe("new");
  });
});
