import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, createCampaign, joinCampaign as join, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let host: string, anna: string, brand: string;

beforeEach(async () => {
  t = await makeTestApp();
  host = (await register(t.app, "host@example.com")).body.token;
  anna = (await register(t.app, "anna@example.com")).body.token;
  brand = (await register(t.app, "brand@example.com")).body.token;
});
afterEach(async () => { await t.close(); });

async function started() {
  const c = await createCampaign(t.app, host, { mapKey: "MAP-20000-00GS2-HWYAE-G4M88" });
  await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
  await join(t.app, brand, c.inviteCode, "orcs", "#5b8fd1");
  await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/start`, headers: auth(host), payload: { expectedRound: 0 } });
  return c;
}
const view = async (id: string, token: string) => (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}/view`, headers: auth(token) })).json();
const command = (id: string, token: string, round: number, cmd: Record<string, unknown>) =>
  t.app.inject({ method: "POST", url: `/api/v1/campaigns/${id}/commands`, headers: auth(token), payload: { expectedRound: round, command: cmd } });

describe("economy over the API", () => {
  it("refuses a building whose research is missing", async () => {
    const c = await started();
    const v = await view(c.id, anna);
    const home = v.fields.find((f: { ownerId: string }) => f.ownerId === v.me.id);
    const res = await command(c.id, anna, 1, { type: "build", fieldId: home.id, buildingId: "farm" });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe("RESEARCH_REQUIRED");
  });

  it("buys on the market and moves the price", async () => {
    const c = await started();
    const before = await view(c.id, anna);
    const res = await command(c.id, anna, 1, { type: "trade", resourceId: "wood", amount: 10, side: "buy" });
    expect(res.statusCode).toBe(200);
    const after = res.json();
    expect(after.me.resources.gold).toBeLessThan(before.me.resources.gold);
    expect(after.me.resources.wood).toBe(before.me.resources.wood + 10);
    expect(after.market.prices.wood).toBeGreaterThan(before.market.prices.wood);
    expect((await view(c.id, brand)).market.prices.wood).toBe(after.market.prices.wood);
  });

  it("runs the economy when the round ends", async () => {
    const c = await started();
    const before = (await view(c.id, anna)).me;
    expect((await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/next-round`, headers: auth(host), payload: { expectedRound: 1 } })).statusCode).toBe(200);
    const after = (await view(c.id, anna)).me;
    expect(after.resources).not.toEqual(before.resources);
    expect(after.economy.population.total).toBeGreaterThan(0);
  });

  it("still opens and plays a campaign saved by version 0.1", async () => {
    const c = await started();
    const row = t.db.get<{ state_json: string; mode_snapshot_json: string }>("SELECT state_json, mode_snapshot_json FROM campaigns WHERE id = ?", c.id)!;
    const state = JSON.parse(row.state_json);
    state.version = 1;
    delete state.seq;
    delete state.market;
    for (const f of Object.values(state.fields) as { buildings: Record<string, unknown>[] }[]) for (const b of f.buildings) delete b.id;
    for (const p of Object.values(state.players) as Record<string, unknown>[]) { delete p.research; delete p.growthTimer; delete p.starvingRounds; }
    const mode = JSON.parse(row.mode_snapshot_json);
    delete mode.format;
    delete mode.rules.economy;
    t.db.run("UPDATE campaigns SET state_json = ?, mode_snapshot_json = ? WHERE id = ?", JSON.stringify(state), JSON.stringify(mode), c.id);

    const v = await view(c.id, anna);
    expect(v.me.research).toEqual({ done: [], pending: [] });
    expect(v.market.prices.wood).toBeGreaterThan(0);
    expect((await command(c.id, anna, 1, { type: "trade", resourceId: "wood", amount: 1, side: "buy" })).statusCode).toBe(200);
    expect((await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/next-round`, headers: auth(host), payload: { expectedRound: 1 } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${c.id}/mode`, headers: auth(anna) })).json().rules.economy).toBeDefined();
  });
});
