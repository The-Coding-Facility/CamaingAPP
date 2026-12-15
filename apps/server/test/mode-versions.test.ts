import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createModesService, createStubModesService } from "../src/modes-service.js";
import { DEFAULT_SETTINGS, REPO_MODES, auth, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let host: string;
beforeEach(async () => {
  const repo = createModesService(REPO_MODES, { watch: false });
  const latest = repo.get("crowns-and-blades")!;
  const old = structuredClone(latest);
  old.meta.version = "0.0.9";
  old.terrain.plains!.slots = 3;
  repo.close();
  t = await makeTestApp({ modes: createStubModesService({ "crowns-and-blades": latest, "crowns-and-blades@0.0.9": old }) });
  host = (await register(t.app, "host@example.com")).body.token;
});
afterEach(() => t.close());

describe("mode versions (0.12.0)", () => {
  it("lists every version with its mode and whether it is the newest", async () => {
    const res = await t.app.inject({ method: "GET", url: "/api/v1/modes", headers: auth(host) });
    expect(res.json().map((m: { id: string; base: string; latest: boolean; version: string }) => [m.id, m.base, m.latest, m.version])).toEqual([
      ["crowns-and-blades", "crowns-and-blades", true, expect.any(String)],
      ["crowns-and-blades@0.0.9", "crowns-and-blades", false, "0.0.9"],
    ]);
  });

  it("starts a campaign on an older version and keeps it after a mode-format refresh", async () => {
    const res = await t.app.inject({ method: "POST", url: "/api/v1/campaigns", headers: auth(host), payload: { name: "Old Rules", modeId: "crowns-and-blades@0.0.9", settings: DEFAULT_SETTINGS } });
    expect(res.statusCode).toBe(200);
    const id = res.json().id as string;
    const mode = async () => (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}/mode`, headers: auth(host) })).json();
    expect((await mode()).meta.version).toBe("0.0.9");
    const stale = { ...(await mode()), format: 0 };
    t.db.run("UPDATE campaigns SET mode_snapshot_json = ? WHERE id = ?", JSON.stringify(stale), id);
    const refreshed = await mode();
    expect(refreshed.format).not.toBe(0);
    expect(refreshed.meta.version).toBe("0.0.9");
    expect(refreshed.terrain.plains.slots).toBe(3);
  });
});
