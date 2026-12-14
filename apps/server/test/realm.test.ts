import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sendDueReminders } from "../src/campaigns/reminders.js";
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

async function started(settings: Record<string, unknown> = {}) {
  const c = await createCampaign(t.app, host, { mapKey: "MAP-20000-00GS2-HWYAE-G4M88", ...settings });
  await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
  await join(t.app, brand, c.inviteCode, "orcs", "#5b8fd1");
  await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/start`, headers: auth(host), payload: { expectedRound: 0 } });
  return c;
}
const url = (id: string, path: string) => `/api/v1/campaigns/${id}/${path}`;
const view = async (id: string, token: string) => (await t.app.inject({ method: "GET", url: url(id, "view"), headers: auth(token) })).json();
const detail = async (id: string, token: string) => (await t.app.inject({ method: "GET", url: `/api/v1/campaigns/${id}`, headers: auth(token) })).json();
const command = (id: string, token: string, round: number, cmd: Record<string, unknown>) => t.app.inject({ method: "POST", url: url(id, "commands"), headers: auth(token), payload: { expectedRound: round, command: cmd } });
const hostCommand = (id: string, round: number, cmd: Record<string, unknown>) => t.app.inject({ method: "POST", url: url(id, "host-commands"), headers: auth(host), payload: { expectedRound: round, command: cmd } });
const nextRound = (id: string, round: number) => t.app.inject({ method: "POST", url: url(id, "next-round"), headers: auth(host), payload: { expectedRound: round } });
const setMail = (id: string, token: string, email: boolean) => t.app.inject({ method: "PUT", url: url(id, "notifications"), headers: auth(token), payload: { email } });

describe("realm over the API", () => {
  it("takes edicts, diplomacy and messages from players", async () => {
    const c = await started();
    const a = await view(c.id, anna);
    const b = await view(c.id, brand);
    expect((await command(c.id, anna, 1, { type: "issueEdict", edictId: "propaganda" })).statusCode).toBe(200);
    expect((await command(c.id, anna, 1, { type: "proposeTreaty", to: b.me.id, kind: "non_aggression" })).statusCode).toBe(200);
    const msg = await command(c.id, anna, 1, { type: "sendMessage", channel: "direct", to: b.me.id, text: "Peace?" });
    expect(msg.statusCode).toBe(200);
    expect((await view(c.id, brand)).messages.map((m: { text: string }) => m.text)).toEqual(["Peace?"]);
    expect((await view(c.id, host)).messages).toEqual([]);
    const bad = await command(c.id, anna, 1, { type: "issueEdict", edictId: "propaganda" });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().error.code).toBe("COOLDOWN");
    expect(a.me.edictOptions.length).toBeGreaterThan(0);
  });

  it("lets the host change resources, settings and remove a player", async () => {
    const c = await started();
    const a = await view(c.id, anna);
    const res = await hostCommand(c.id, 1, { type: "setResources", playerId: a.me.id, resources: { gold: 1234 } });
    expect(res.statusCode).toBe(200);
    expect((await view(c.id, anna)).me.resources.gold).toBe(1234);
    expect((await command(c.id, anna, 1, { type: "issueEdict", edictId: "propaganda" })).statusCode).toBe(200);
    await hostCommand(c.id, 1, { type: "updateSettings", patch: { inactiveHost: true } });
    expect((await detail(c.id, host)).settings.inactiveHost).toBe(true);
    const b = await view(c.id, brand);
    expect((await hostCommand(c.id, 1, { type: "removePlayer", playerId: b.me.id })).statusCode).toBe(200);
    expect((await detail(c.id, host)).members.map((m: { playerId: string }) => m.playerId)).toEqual([a.me.id]);
    expect((await t.app.inject({ method: "GET", url: url(c.id, "view"), headers: auth(brand) })).statusCode).toBe(403);
  });

  it("with an inactive host the last Ready starts the next round", async () => {
    const c = await started({ inactiveHost: true });
    expect((await detail(c.id, host)).settings.inactiveHost).toBe(true);
    await command(c.id, anna, 1, { type: "setReady", ready: true });
    expect((await view(c.id, host)).round).toBe(1);
    await command(c.id, brand, 1, { type: "setReady", ready: true });
    expect((await view(c.id, host)).round).toBe(2);
  });

  it("advances at once when the host turns on the inactive host while everyone is ready (0.10.0)", async () => {
    const c = await started();
    await command(c.id, anna, 1, { type: "setReady", ready: true });
    await command(c.id, brand, 1, { type: "setReady", ready: true });
    expect((await view(c.id, host)).round).toBe(1);
    await hostCommand(c.id, 1, { type: "updateSettings", patch: { inactiveHost: true } });
    expect((await view(c.id, host)).round).toBe(2);
  });

  it("sends round e-mails only to members who want them", async () => {
    const c = await started();
    expect((await setMail(c.id, anna, true)).statusCode).toBe(200);
    expect((await detail(c.id, anna)).emailNotifications).toBe(true);
    expect((await detail(c.id, brand)).emailNotifications).toBe(false);
    expect((await setMail(c.id, host, true)).statusCode).toBe(403);
    t.mail.sent = [];
    await nextRound(c.id, 1);
    await new Promise((r) => setTimeout(r, 10));
    expect(t.mail.sent.map((m) => m.to)).toEqual(["anna@example.com"]);
    expect(t.mail.sent[0]!.subject).toContain("Round 2");
  });

  it("reminds accepted invitees once, an hour before an appointment", async () => {
    const c = await started();
    await setMail(c.id, anna, true);
    await setMail(c.id, brand, true);
    const b = await view(c.id, brand);
    const at = new Date(Date.now() + 30 * 60_000).toISOString();
    await command(c.id, anna, 1, { type: "proposeAppointment", title: "Battle night", at, invitees: [b.me.id] });
    const id = (await view(c.id, anna)).appointments[0].id;
    await command(c.id, brand, 1, { type: "answerAppointment", appointmentId: id, answer: "accepted" });
    t.mail.sent = [];
    await sendDueReminders(t.db, t.mail, Date.now());
    await sendDueReminders(t.db, t.mail, Date.now());
    expect(t.mail.sent.map((m) => m.to).sort()).toEqual(["anna@example.com", "brand@example.com"]);
    expect(t.mail.sent[0]!.subject).toContain("Battle night");
  });

  it("reminds the host too when he accepted an appointment (0.10.0)", async () => {
    const c = await started();
    const at = new Date(Date.now() + 30 * 60_000).toISOString();
    await command(c.id, anna, 1, { type: "proposeAppointment", title: "Siege night", at, invitees: ["host"] });
    const id = (await view(c.id, anna)).appointments[0].id;
    await hostCommand(c.id, 1, { type: "answerAppointment", appointmentId: id, answer: "accepted" });
    t.mail.sent = [];
    await sendDueReminders(t.db, t.mail, Date.now());
    expect(t.mail.sent.map((m) => m.to)).toContain("host@example.com");
  });

  it("marks a won campaign as ended and still allows chat", async () => {
    const c = await started();
    const a = await view(c.id, anna);
    await hostCommand(c.id, 1, { type: "endCampaign", winners: [a.me.id] });
    expect((await detail(c.id, anna)).status).toBe("ended");
    expect((await command(c.id, anna, 1, { type: "sendMessage", channel: "proclamation", text: "GG" })).statusCode).toBe(200);
    expect((await command(c.id, anna, 1, { type: "setReady", ready: true })).statusCode).toBe(409);
    expect((await hostCommand(c.id, 1, { type: "sendMessage", channel: "proclamation", text: "Well played, all." })).statusCode).toBe(200);
    expect((await hostCommand(c.id, 1, { type: "announce", to: "all", text: "Again?" })).statusCode).toBe(409);
  });
});
