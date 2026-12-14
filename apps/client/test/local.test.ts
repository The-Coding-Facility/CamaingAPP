import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { createLocalBackend } from "../src/backend/local.js";
import { localDb } from "../src/backend/local-db.js";
import { armed } from "./render.js";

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
  dominationPct: 60,
  roundLimit: 36,
  inactiveHost: false,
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
    const p1 = detail.members[0]!.playerId!;
    // No start army: the first troops are recruited at the capital and arrive next round.
    const view = await b.getView(c.id, p1);
    expect(view.forces.filter((f) => f.ownerId === p1)).toHaveLength(0);
    expect(view.me!.resources.research_points).toBe(400);
    const site = view.me!.recruitSites[0]!;
    const soldier = { kind: "unit" as const, name: "Spearmen", typeId: "infantry", models: 10, points: 80, equipment: [], skills: [] };
    await b.sendCommand(c.id, { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier }, 1, p1);
    await expect(b.nextRound(c.id, 0)).rejects.toMatchObject({ code: "STALE_ROUND" });
    await b.nextRound(c.id, 1);
    expect((await b.getView(c.id, "host")).round).toBe(2);

    const round2 = await b.getView(c.id, p1);
    const force = round2.forces.find((f) => f.ownerId === p1)!;
    expect(force.fieldId).toBe(site.fieldId);
    const here = round2.fields.find((f) => f.id === force.fieldId)!;
    const target = round2.fields.find(
      (f) => Math.max(Math.abs(f.q - here.q), Math.abs(f.r - here.r), Math.abs(f.q + f.r - here.q - here.r)) === 1 && ["plains", "forest", "desert", "ruins", "ford"].includes(f.terrain),
    )!;
    const ap = round2.me!.ap;
    const after = await b.sendCommand(c.id, { type: "planMove", forceId: force.id, to: target.id }, 2, p1);
    expect(after.me!.ap).toBe(ap - 1);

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

  it("plays the economy on this device", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Market Day", modeId: "crowns-and-blades", settings, localPlayers: players });
    const p1 = (await b.getCampaign(c.id)).members[0]!.playerId;
    const before = await b.getView(c.id, p1);
    const home = before.fields.find((f) => f.ownerId === p1)!;
    await expect(b.sendCommand(c.id, { type: "build", fieldId: home.id, buildingId: "farm" }, 1, p1)).rejects.toMatchObject({ code: "RESEARCH_REQUIRED" });
    const after = await b.sendCommand(c.id, { type: "trade", resourceId: "wood", amount: 10, side: "buy" }, 1, p1);
    expect(after.me!.resources.gold).toBeLessThan(before.me!.resources.gold!);
    expect(after.market.prices.wood).toBeGreaterThan(before.market.prices.wood!);
    await b.nextRound(c.id, 1);
    expect((await b.getView(c.id, p1)).me!.resources).not.toEqual(after.me!.resources);
    await b.deleteCampaign(c.id);
  });

  it("opens a Test-mode campaign saved by version 0.1", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Old Save", modeId: "crowns-and-blades", settings, localPlayers: players });
    const rec = (await localDb.get(c.id))!;
    const state = rec.state as unknown as Record<string, unknown> & { fields: Record<string, { buildings: Record<string, unknown>[] }>; players: Record<string, Record<string, unknown>> };
    state.version = 1;
    delete state.seq;
    delete state.market;
    for (const f of Object.values(state.fields)) for (const x of f.buildings) delete x.id;
    for (const p of Object.values(state.players)) { delete p.research; delete p.growthTimer; delete p.starvingRounds; }
    const snap = rec.modeSnapshot as unknown as Record<string, unknown> & { rules: Record<string, unknown> };
    delete snap.format;
    delete snap.rules.economy;
    await localDb.put(rec);

    const p1 = (await b.getCampaign(c.id)).members[0]!.playerId;
    expect((await b.getView(c.id, p1)).me!.research).toEqual({ done: [], pending: [] });
    await b.sendCommand(c.id, { type: "trade", resourceId: "wood", amount: 1, side: "buy" }, 1, p1);
    await b.nextRound(c.id, 1);
    expect((await b.getModeData(c.id)).rules.economy).toBeDefined();
    await b.deleteCampaign(c.id);
  });

  it("lets the host edit armies and fights battles on this device", async () => {
    const b = createLocalBackend({ modes: { ...modes, "crowns-and-blades": armed(modes["crowns-and-blades"]!) } });
    const c = await b.createCampaign({ name: "Skirmish", modeId: "crowns-and-blades", settings, localPlayers: players });
    const [p1, p2] = (await b.getCampaign(c.id)).members.map((m) => m.playerId!);
    const v1 = await b.getView(c.id, p1!);
    const own = v1.forces.find((f) => f.ownerId === p1)!;
    const edited = await b.sendHostCommand(c.id, { type: "editSoldier", forceId: own.id, soldierId: own.soldiers![0]!.id, patch: { notes: "Veteran" } }, 1);
    expect(edited.forces.find((f) => f.id === own.id)!.soldiers![0]!.notes).toBe("Veteran");

    // Put p2's force next to p1's force on p2's own field, then attack it.
    const rec = (await localDb.get(c.id))!;
    const st = rec.state;
    const a = st.fields[own.fieldId]!;
    const target = Object.values(st.fields).find((f) => !f.ownerId && Math.max(Math.abs(f.q - a.q), Math.abs(f.r - a.r), Math.abs(f.q + f.r - a.q - a.r)) === 1)!;
    target.ownerId = p2!;
    target.terrain = "plains";
    Object.values(st.forces).find((f) => f.ownerId === p2)!.fieldId = target.id;
    await localDb.put(rec);
    await b.sendCommand(c.id, { type: "planMove", forceId: own.id, to: target.id }, 1, p1);
    await b.nextRound(c.id, 1);
    const war = await b.getView(c.id, "host");
    expect(war.phase).toBe("intermission");
    expect(war.round).toBe(1);
    await b.sendHostCommand(c.id, { type: "decideBattle", battleId: war.battles[0]!.id, winner: p2!, outcomes: {} }, 1);
    await b.nextRound(c.id, 1);
    expect((await b.getView(c.id, "host")).round).toBe(2);
    await b.deleteCampaign(c.id);
  });
});

describe("local realm", () => {
  it("advances by itself when every player is ready and the host is inactive", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "No host", modeId: "crowns-and-blades", settings: { ...settings, inactiveHost: true }, localPlayers: players });
    const [p1, p2] = (await b.getCampaign(c.id)).members.map((m) => m.playerId!);
    await b.sendCommand(c.id, { type: "setReady", ready: true }, 1, p1);
    expect((await b.getView(c.id, "host")).round).toBe(1);
    await b.sendCommand(c.id, { type: "setReady", ready: true }, 1, p2);
    expect((await b.getView(c.id, "host")).round).toBe(2);
    await b.deleteCampaign(c.id);
  });

  it("advances at once when the host turns on the inactive host while everyone is ready (0.10.0)", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Late switch", modeId: "crowns-and-blades", settings, localPlayers: players });
    const [p1, p2] = (await b.getCampaign(c.id)).members.map((m) => m.playerId!);
    await b.sendCommand(c.id, { type: "setReady", ready: true }, 1, p1);
    await b.sendCommand(c.id, { type: "setReady", ready: true }, 1, p2);
    expect((await b.getView(c.id, "host")).round).toBe(1);
    await b.sendHostCommand(c.id, { type: "updateSettings", patch: { inactiveHost: true } }, 1);
    expect((await b.getView(c.id, "host")).round).toBe(2);
    await b.deleteCampaign(c.id);
  });

  it("runs quests, announcements, settings and the end of a campaign offline", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Saga", modeId: "crowns-and-blades", settings, localPlayers: players });
    const [p1] = (await b.getCampaign(c.id)).members.map((m) => m.playerId!);
    await b.sendHostCommand(c.id, { type: "saveQuest", quest: { name: "Relic", story: "", objective: "Find it", reward: { gold: 100 }, penalty: {}, participants: [p1!], visibleTo: "all", deadlineRound: null, immediately: true } }, 1);
    await b.sendHostCommand(c.id, { type: "announce", to: "all", text: "Winter is near." }, 1);
    await b.sendHostCommand(c.id, { type: "updateSettings", patch: { inactiveHost: true } }, 1);
    expect((await b.getCampaign(c.id)).settings.inactiveHost).toBe(true);
    const v = await b.getView(c.id, p1);
    expect(v.quests.map((q) => q.name)).toEqual(["Relic"]);
    expect(v.log.some((e) => e.kind === "hostEvent")).toBe(true);
    await b.sendHostCommand(c.id, { type: "endCampaign", winners: [p1!] }, 1);
    expect((await b.getCampaign(c.id)).status).toBe("ended");
    expect((await b.sendCommand(c.id, { type: "sendMessage", channel: "proclamation", text: "GG" }, 1, p1)).messages).toHaveLength(1);
    expect((await b.sendHostCommand(c.id, { type: "sendMessage", channel: "proclamation", text: "Well played." }, 1)).messages).toHaveLength(2);
    await expect(b.setEmailNotifications(c.id, true)).rejects.toMatchObject({ code: "LOCAL_NO_MAIL" });
    await b.deleteCampaign(c.id);
  });
});

describe("local shell", () => {
  it("shows the default Field Manual offline and refuses server-only features", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.getContent();
    expect(c.handbook.length).toBeGreaterThanOrEqual(12);
    expect(c.announcements).toEqual([]);
    await expect(b.sendFeedback({ kind: "bug", text: "x" })).rejects.toMatchObject({ code: "SERVER_ONLY" });
    await expect(b.friends()).rejects.toMatchObject({ code: "SERVER_ONLY" });
    expect(b.admin).toBeNull();
  });
});

describe("pass and play", () => {
  it("stores PINs hashed and checks them", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({ name: "Kitchen Table", modeId: "crowns-and-blades", settings, localPlayers: [players[0]!, { ...players[1]!, pin: "4321" }], passAndPlay: true });
    const d = await b.getCampaign(c.id);
    expect(d.passAndPlay).toBe(true);
    expect(d.pinPlayers).toEqual(["p2"]);
    const raw = JSON.stringify(await localDb.get(c.id));
    expect(raw).not.toContain("4321");
    expect(await b.checkPin!(c.id, "p2", "4321")).toBe(true);
    expect(await b.checkPin!(c.id, "p2", "1234")).toBe(false);
    expect(await b.checkPin!(c.id, "p1", "")).toBe(true);
  });

  it("refuses a PIN that is not four digits", async () => {
    const b = createLocalBackend({ modes });
    await expect(b.createCampaign({ name: "Bad Pin", modeId: "crowns-and-blades", settings, localPlayers: [players[0]!, { ...players[1]!, pin: "12a" }], passAndPlay: true })).rejects.toMatchObject({ code: "BAD_PIN" });
  });
});

describe("lazy Test mode", () => {
  it("offers every call of the real local backend and loads it on first use", async () => {
    const { createLazyLocalBackend } = await import("../src/backend/lazy-local.js");
    const lazy = createLazyLocalBackend();
    const real = createLocalBackend({ modes });
    expect(Object.keys(lazy).sort()).toEqual(Object.keys(real).sort());
    expect(lazy.kind).toBe("local");
    expect((await lazy.listModes()).map((m) => m.id)).toContain("crowns-and-blades");
  });
});
