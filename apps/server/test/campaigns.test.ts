import { once } from "node:events";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { armedModes, auth, createCampaign, joinCampaign as join, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let host: string, anna: string, brand: string;

beforeEach(async () => {
  t = await makeTestApp({ modes: armedModes() });
  host = (await register(t.app, "host@example.com")).body.token;
  anna = (await register(t.app, "anna@example.com")).body.token;
  brand = (await register(t.app, "brand@example.com")).body.token;
});
afterEach(async () => { await t.close(); });

/** Fixed map (seed 1, mode defaults) so the move test always finds a plain neighbour. */
const FIXED_MAP = "MAP-20000-00GS2-HWYAE-G4M88";

async function started() {
  const c = await createCampaign(t.app, host, { mapKey: FIXED_MAP });
  expect((await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b")).statusCode).toBe(200);
  expect((await join(t.app, brand, c.inviteCode, "orcs", "#5b8fd1")).statusCode).toBe(200);
  const res = await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/start`, headers: auth(host), payload: { expectedRound: 0 } });
  expect(res.statusCode).toBe(200);
  return c;
}

describe("modes API", () => {
  it("lists Crowns and Blades with wizard data", async () => {
    const res = await t.app.inject({ method: "GET", url: "/api/v1/modes", headers: auth(host) });
    const mode = res.json()[0];
    expect(mode.id).toBe("crowns-and-blades");
    expect(mode.factions).toHaveLength(16);
    expect(mode.mapgenDefaults.hexCount).toBe(50);
  });
});

describe("campaigns", () => {
  it("creates a campaign in setup with an invite code", async () => {
    const c = await createCampaign(t.app, host);
    expect(c.inviteCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    const list = await t.app.inject({ method: "GET", url: "/api/v1/campaigns", headers: auth(host) });
    expect(list.json().hosted[0]).toMatchObject({ id: c.id, status: "setup", isHost: true, joinedCount: 0 });
  });

  it("hides the invite code from players", async () => {
    const c = await createCampaign(t.app, host);
    await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    const detail = await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}`, headers: auth(anna) });
    expect(detail.json().inviteCode).toBeUndefined();
    expect(detail.json().members).toHaveLength(1);
  });

  it("refuses a taken faction unless duplicates are allowed", async () => {
    const c = await createCampaign(t.app, host);
    await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    const res = await join(t.app, brand, c.inviteCode, "humans_1", "#5b8fd1");
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("FACTION_TAKEN");
    const c2 = await createCampaign(t.app, host, { allowDuplicateFactions: true });
    await join(t.app, anna, c2.inviteCode, "humans_1", "#e8545b");
    expect((await join(t.app, brand, c2.inviteCode, "humans_1", "#5b8fd1")).statusCode).toBe(200);
  });

  it("previews an invite with the taken factions and colors", async () => {
    const c = await createCampaign(t.app, host);
    await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    const res = await t.app.inject({ method: "GET", url: `/api/v1/campaigns/invite/${c.inviteCode.toLowerCase()}`, headers: auth(brand) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: c.id, name: "Siege of the Ashen Vale", modeId: "crowns-and-blades", status: "setup", joinedCount: 1, takenFactions: ["humans_1"], takenColors: ["#e8545b"], allowDuplicateFactions: false });
    expect(res.json().inviteCode).toBeUndefined();
    expect((await t.app.inject({ method: "GET", url: "/api/v1/campaigns/invite/ZZZZ-ZZZZ", headers: auth(brand) })).statusCode).toBe(404);
  });

  it("refuses a taken color and unknown invite codes", async () => {
    const c = await createCampaign(t.app, host);
    await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    expect((await join(t.app, brand, c.inviteCode, "orcs", "#e8545b")).json().error.code).toBe("COLOR_TAKEN");
    expect((await join(t.app, brand, "0000-0000", "orcs", "#5b8fd1")).statusCode).toBe(404);
  });

  it("starts the game once, even when start is tapped twice", async () => {
    const c = await createCampaign(t.app, host);
    await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
    await join(t.app, brand, c.inviteCode, "orcs", "#5b8fd1");
    const url = `/api/v1/campaigns/${c.id}/start`;
    const [a, b] = await Promise.all([
      t.app.inject({ method: "POST", url, headers: auth(host), payload: { expectedRound: 0 } }),
      t.app.inject({ method: "POST", url, headers: auth(host), payload: { expectedRound: 0 } }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const view = await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/view`, headers: auth(host) });
    const capitals = view.json().fields.filter((f: { buildings: { typeId: string }[] | null }) => f.buildings?.some((x) => x.typeId === "capital"));
    expect(capitals).toHaveLength(2);
    expect(view.json().round).toBe(1);
  });

  it("gives players their own view without foreign secrets", async () => {
    const c = await started();
    const res = await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/view`, headers: auth(anna) });
    const view = res.json();
    expect(view.isHost).toBe(false);
    expect(view.me.factionId).toBe("humans_1");
    for (const p of view.players.filter((x: { id: string }) => x.id !== view.me.id)) expect(p.resources).toBeNull();
    for (const f of view.forces.filter((x: { ownerId: string }) => x.ownerId !== view.me.id)) expect(f.plannedPath).toBeNull();
  });

  it("serves the campaign's mode snapshot to members only", async () => {
    const c = await started();
    const res = await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/mode`, headers: auth(anna) });
    expect(res.statusCode).toBe(200);
    expect(res.json().meta.id).toBe("crowns-and-blades");
    expect(res.json().terrain.plains.color).toMatch(/^#/);
    const outsider = (await register(t.app, "mallory@example.com")).body.token;
    expect((await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/mode`, headers: auth(outsider) })).statusCode).toBe(403);
  });

  it("keeps outsiders out", async () => {
    const c = await started();
    const outsider = (await register(t.app, "eve@example.com")).body.token;
    expect((await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/view`, headers: auth(outsider) })).statusCode).toBe(403);
  });

  it("applies a player's move command and reports rule errors", async () => {
    const c = await started();
    const view = (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/view`, headers: auth(anna) })).json();
    const force = view.forces.find((f: { ownerId: string }) => f.ownerId === view.me.id);
    const here = view.fields.find((f: { id: string }) => f.id === force.fieldId);
    const target = view.fields.find((f: { q: number; r: number; terrain: string }) =>
      Math.max(Math.abs(f.q - here.q), Math.abs(f.r - here.r), Math.abs(f.q + f.r - here.q - here.r)) === 1 && ["plains", "forest", "desert", "ruins", "ford"].includes(f.terrain));
    const res = await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/commands`, headers: auth(anna), payload: { expectedRound: 1, command: { type: "planMove", forceId: force.id, to: target.id } } });
    expect(res.statusCode).toBe(200);
    expect(res.json().me.ap).toBe(2);
    const bad = await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/commands`, headers: auth(anna), payload: { expectedRound: 1, command: { type: "claimField", fieldId: target.id } } });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().error.code).toBe("CANNOT_CLAIM");
  });

  it("lets only the host end the round, and rejects a stale round", async () => {
    const c = await started();
    const url = `/api/v1/campaigns/${c.id}/next-round`;
    expect((await t.app.inject({ method: "POST", url, headers: auth(anna), payload: { expectedRound: 1 } })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "POST", url, headers: auth(host), payload: { expectedRound: 1 } })).statusCode).toBe(200);
    const stale = await t.app.inject({ method: "POST", url, headers: auth(host), payload: { expectedRound: 1 } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("STALE_ROUND");
  });

  it("notifies members over WebSocket after a new round", async () => {
    const c = await started();
    await t.app.listen({ port: 0, host: "127.0.0.1" });
    const port = (t.app.server.address() as { port: number }).port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/ws?token=${anna}`);
    await once(ws, "open");
    const msg = once(ws, "message");
    await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/next-round`, headers: auth(host), payload: { expectedRound: 1 } });
    const [data] = await msg;
    expect(JSON.parse(String(data))).toEqual({ type: "campaign-updated", campaignId: c.id, round: 2 });
    ws.close();
  });

  it("archives and deletes campaigns for the host only", async () => {
    const c = await started();
    expect((await t.app.inject({ method: "DELETE", url: `/api/v1/campaigns/${c.id}`, headers: auth(anna) })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/archive`, headers: auth(host) })).statusCode).toBe(200);
    const list = await t.app.inject({ method: "GET", url: "/api/v1/campaigns", headers: auth(host) });
    expect(list.json().hosted[0].status).toBe("archived");
    expect((await t.app.inject({ method: "DELETE", url: `/api/v1/campaigns/${c.id}`, headers: auth(host) })).statusCode).toBe(204);
  });
});
