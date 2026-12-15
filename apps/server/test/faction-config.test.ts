import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, auth, joinCampaign, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let host: string;
let anna: string;
beforeEach(async () => {
  t = await makeTestApp();
  host = (await register(t.app, "host@example.com")).body.token;
  anna = (await register(t.app, "anna@example.com")).body.token;
});
afterEach(() => t.close());

const factionConfig = { factions: [{ name: "Ash Kings", typeId: "placeholdertype" }, { name: "Rust Saints", typeId: "placeholdertype" }] };
async function create(settings: Record<string, unknown>) {
  const res = await t.app.inject({ method: "POST", url: "/api/v1/campaigns", headers: auth(host), payload: { name: "Dust", modeId: "burning-worlds", settings: { ...DEFAULT_SETTINGS, ...settings } } });
  return res;
}

describe("created factions on the server (0.12.0)", () => {
  it("replace the gangs in the campaign's mode, its invite preview and when joining", async () => {
    const res = await create({ factionConfig });
    expect(res.statusCode).toBe(200);
    const id = res.json().id as string;
    const mode = (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}/mode`, headers: auth(host) })).json();
    expect(Object.keys(mode.factions)).toEqual(["faction_1", "faction_2"]);
    const code = (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}`, headers: auth(host) })).json().inviteCode as string;
    const preview = (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/invite/${code}`, headers: auth(anna) })).json();
    expect(preview.factions.map((f: { id: string; name: { en: string } }) => [f.id, f.name.en])).toEqual([["faction_1", "Ash Kings"], ["faction_2", "Rust Saints"]]);
    expect((await joinCampaign(t.app, anna, code, "gang_1", "#e8545b")).statusCode).toBe(400);
    expect((await joinCampaign(t.app, anna, code, "faction_2", "#e8545b")).statusCode).toBe(200);
  });

  it("refuses a configuration with an unknown faction type", async () => {
    const res = await create({ factionConfig: { factions: [{ name: "X", typeId: "nope" }] } });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe("UNKNOWN_FACTION_TYPE");
  });

  it("keeps the created factions when the mode snapshot is refreshed after an app update", async () => {
    const id = (await create({ factionConfig })).json().id as string;
    const row = t.db.get<{ mode_snapshot_json: string }>("SELECT mode_snapshot_json FROM campaigns WHERE id = ?", id)!;
    t.db.run("UPDATE campaigns SET mode_snapshot_json = ? WHERE id = ?", JSON.stringify({ ...JSON.parse(row.mode_snapshot_json), format: 0 }), id);
    const mode = (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}/mode`, headers: auth(host) })).json();
    expect(Object.keys(mode.factions)).toEqual(["faction_1", "faction_2"]);
  });
});
