import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, createCampaign, joinCampaign, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let host: string, anna: string, annaId: string;
beforeEach(async () => {
  t = await makeTestApp();
  host = (await register(t.app, "host@example.com", undefined, "Hostia")).body.token;
  const a = await register(t.app, "anna@example.com", undefined, "Anna");
  anna = a.body.token;
  annaId = a.body.user.id;
});
afterEach(async () => { await t.close(); });

const req = (method: "GET" | "POST" | "DELETE", url: string, token: string, payload?: unknown) => t.app.inject({ method, url: `/api/v1${url}`, headers: auth(token), ...(payload ? { payload } : {}) });

describe("friends", () => {
  it("adds a friend by display name, any letter case", async () => {
    expect((await req("POST", "/friends", host, { name: "anna" })).json()).toEqual({ id: annaId, displayName: "Anna" });
    expect((await req("GET", "/friends", host)).json()).toEqual([{ id: annaId, displayName: "Anna" }]);
    expect((await req("GET", "/friends", anna)).json()).toEqual([]);
    expect((await req("POST", "/friends", host, { name: "Nobody" })).json().error.code).toBe("NO_SUCH_USER");
    expect((await req("POST", "/friends", host, { name: "Hostia" })).json().error.code).toBe("SELF");
    expect((await req("DELETE", `/friends/${annaId}`, host)).statusCode).toBe(204);
    expect((await req("GET", "/friends", host)).json()).toEqual([]);
  });

  it("asks for the e-mail when several players share the name", async () => {
    const other = await register(t.app, "anna2@example.com", undefined, "Anna");
    const res = await req("POST", "/friends", host, { name: "Anna" });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("AMBIGUOUS_NAME");
    expect(JSON.stringify(res.json())).not.toContain("@example.com");
    expect((await req("POST", "/friends", host, { email: "ANNA2@example.com" })).json().id).toBe(other.body.user.id);
  });
});

describe("invitations", () => {
  it("the host invites a friend, who sees it and joins with it", async () => {
    const c = await createCampaign(t.app, host);
    expect((await req("POST", `/campaigns/${c.id}/invite`, host, { userId: annaId })).json().error.code).toBe("NOT_A_FRIEND");
    await req("POST", "/friends", host, { name: "Anna" });
    expect((await req("POST", `/campaigns/${c.id}/invite`, host, { userId: annaId })).statusCode).toBe(200);
    expect((await req("POST", `/campaigns/${c.id}/invite`, anna, { userId: annaId })).statusCode).toBe(403);
    const inv = (await req("GET", "/invitations", anna)).json();
    expect(inv).toEqual([expect.objectContaining({ campaignId: c.id, campaignName: "Siege of the Ashen Vale", hostName: "Hostia", inviteCode: c.inviteCode })]);
    expect(JSON.stringify(inv)).not.toContain("@");
    await joinCampaign(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    expect((await req("GET", "/invitations", anna)).json()).toEqual([]);
    expect((await req("POST", `/campaigns/${c.id}/invite`, host, { userId: annaId })).json().error.code).toBe("ALREADY_MEMBER");
  });

  it("only the recipient dismisses an invitation", async () => {
    const c = await createCampaign(t.app, host);
    await req("POST", "/friends", host, { name: "Anna" });
    await req("POST", `/campaigns/${c.id}/invite`, host, { userId: annaId });
    const [inv] = (await req("GET", "/invitations", anna)).json();
    expect((await req("DELETE", `/invitations/${inv.id}`, host)).statusCode).toBe(404);
    expect((await req("DELETE", `/invitations/${inv.id}`, anna)).statusCode).toBe(204);
    expect((await req("GET", "/invitations", anna)).json()).toEqual([]);
  });

  it("only while the campaign is still being set up", async () => {
    const c = await createCampaign(t.app, host, { playerCount: 1 });
    await req("POST", "/friends", host, { name: "Anna" });
    const b = await register(t.app, "brand@example.com", undefined, "Brand");
    await joinCampaign(t.app, b.body.token, c.inviteCode, "orcs", "#5b8fd1");
    expect((await req("POST", `/campaigns/${c.id}/invite`, host, { userId: annaId })).json().error.code).toBe("CAMPAIGN_FULL");
  });
});
