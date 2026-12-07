import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { createLocalBackend } from "../src/backend/local.js";

let modes: Record<string, ModeData>;
beforeAll(() => {
  modes = loadBundledModes();
});

const settings: CampaignSettings = {
  playerCount: 2,
  apPerRound: 3,
  maxAp: 6,
  startingGold: 500,
  fogOfWar: true,
  randomEvents: false,
  visibleBattles: true,
  randomSpawn: false,
  teams: false,
  advancedDiplomacy: false,
  allowDuplicateFactions: false,
  lockManualDice: false,
  merchantThreshold: 800,
  campaignTheme: "player",
  startVariant: "castle",
  victory: "host",
  mapKey: "MAP-20000-00GS2-HWYAE-G4M88",
  labels: {},
};

const players = [
  { name: "Anna", factionId: "humans_1", color: "#e8545b" },
  { name: "Brand", factionId: "orcs", color: "#5b8fd1" },
];

describe("bundled modes", () => {
  it("contains Crowns and Blades", () => {
    expect(Object.keys(modes)).toContain("crowns-and-blades");
  });
});

describe("local backend (Test mode)", () => {
  it("runs a campaign on this device and keeps it after a restart", async () => {
    const b = createLocalBackend({ modes });
    expect((await b.me())?.id).toBe("local");
    expect((await b.listModes()).map((m) => m.id)).toContain("crowns-and-blades");

    const c = await b.createCampaign({ name: "Kitchen Table War", modeId: "crowns-and-blades", settings, localPlayers: players });
    expect(c.status).toBe("active");
    expect((await b.listCampaigns()).hosted.map((x) => x.id)).toContain(c.id);

    const host = await b.getView(c.id, "host");
    expect(host.round).toBe(1);
    expect(host.isHost).toBe(true);

    const detail = await b.getCampaign(c.id);
    const p1 = detail.members[0]!.playerId;
    const view = await b.getView(c.id, p1);
    const force = view.forces.find((f) => f.ownerId === p1)!;
    const here = view.fields.find((f) => f.id === force.fieldId)!;
    const target = view.fields.find(
      (f) => Math.max(Math.abs(f.q - here.q), Math.abs(f.r - here.r), Math.abs(f.q + f.r - here.q - here.r)) === 1 && ["plains", "forest", "desert", "ruins", "ford"].includes(f.terrain),
    )!;
    const after = await b.sendCommand(c.id, { type: "planMove", forceId: force.id, to: target.id }, 1, p1);
    expect(after.me!.ap).toBe(2);

    await expect(b.nextRound(c.id, 0)).rejects.toMatchObject({ code: "STALE_ROUND" });
    await b.nextRound(c.id, 1);
    expect((await b.getView(c.id, "host")).round).toBe(2);

    const restarted = createLocalBackend({ modes });
    expect((await restarted.getView(c.id, "host")).round).toBe(2);
    await restarted.deleteCampaign(c.id);
    expect((await restarted.listCampaigns()).hosted).toHaveLength(0);
  });

  it("needs 2 to 8 local players", async () => {
    const b = createLocalBackend({ modes });
    await expect(b.createCampaign({ name: "Solo", modeId: "crowns-and-blades", settings, localPlayers: players.slice(0, 1) })).rejects.toMatchObject({ code: "LOCAL_PLAYERS" });
  });

  it("reports rule errors with their code", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Rules", modeId: "crowns-and-blades", settings, localPlayers: players });
    const p1 = (await b.getCampaign(c.id)).members[0]!.playerId;
    await expect(b.sendCommand(c.id, { type: "claimField", fieldId: "nowhere" }, 1, p1)).rejects.toMatchObject({ status: 422 });
  });
});
