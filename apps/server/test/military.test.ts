import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

async function started() {
  const c = await createCampaign(t.app, host, { mapKey: "MAP-20000-00GS2-HWYAE-G4M88" });
  await join(t.app, anna, c.inviteCode, "humans_1", "#e8545b");
  await join(t.app, brand, c.inviteCode, "orcs", "#5b8fd1");
  await t.app.inject({ method: "POST", url: `/api/v1/campaigns/${c.id}/start`, headers: auth(host), payload: { expectedRound: 0 } });
  return c;
}
const url = (id: string, path: string) => `/api/v1/campaigns/${id}/${path}`;
const view = async (id: string, token: string) => (await t.app.inject({ method: "GET", url: url(id, "view"), headers: auth(token) })).json();
const command = (id: string, token: string, round: number, cmd: Record<string, unknown>) => t.app.inject({ method: "POST", url: url(id, "commands"), headers: auth(token), payload: { expectedRound: round, command: cmd } });
const hostCommand = (id: string, token: string, round: number, cmd: Record<string, unknown>) => t.app.inject({ method: "POST", url: url(id, "host-commands"), headers: auth(token), payload: { expectedRound: round, command: cmd } });
const nextRound = (id: string, round: number) => t.app.inject({ method: "POST", url: url(id, "next-round"), headers: auth(host), payload: { expectedRound: round } });

type State = { forces: Record<string, { ownerId: string; fieldId: string; soldiers?: unknown[]; characters?: number; units?: number }>; fields: Record<string, { q: number; r: number; ownerId: string | null; terrain: string }>; players: Record<string, { ap: number }> };
const readState = (id: string): State => JSON.parse(t.db.get<{ state_json: string }>("SELECT state_json FROM campaigns WHERE id = ?", id)!.state_json);
const writeState = (id: string, s: unknown) => t.db.run("UPDATE campaigns SET state_json = ? WHERE id = ?", JSON.stringify(s), id);

/** Puts Brand's force on a plains field next to Anna's force and gives Brand that field. */
function faceOff(id: string, annaId: string, brandId: string): { target: string; aForce: string } {
  const s = readState(id);
  const aForce = Object.entries(s.forces).find(([, f]) => f.ownerId === annaId)!;
  const at = s.fields[aForce[1].fieldId]!;
  const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const target = dirs.map(([dq, dr]) => Object.keys(s.fields).find((k) => s.fields[k]!.q === at.q + dq! && s.fields[k]!.r === at.r + dr!)).find((k) => k && !s.fields[k]!.ownerId)!;
  s.fields[target]!.ownerId = brandId;
  s.fields[target]!.terrain = "plains";
  const bForce = Object.values(s.forces).find((f) => f.ownerId === brandId)!;
  bForce.fieldId = target;
  for (const p of Object.values(s.players)) p.ap = 6;
  writeState(id, s);
  return { target, aForce: aForce[0] };
}

describe("military over the API", () => {
  it("recruits at the capital and gets the new force after the round", async () => {
    const c = await started();
    const v = await view(c.id, anna);
    const site = v.me.recruitSites[0];
    const res = await command(c.id, anna, 1, { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: { kind: "unit", name: "Pikes", typeId: "infantry", models: 10, points: 90, equipment: [], skills: [] } });
    expect(res.statusCode).toBe(200);
    expect(res.json().me.recruitments).toHaveLength(1);
    expect((await nextRound(c.id, 1)).statusCode).toBe(200);
    expect((await view(c.id, anna)).forces.some((f: { name: string }) => f.name === "Pikes")).toBe(true);
  });

  it("waits for the host's approval of a recruit and lets players upgrade soldiers (0.12.0)", async () => {
    const c = await started();
    expect((await hostCommand(c.id, host, 1, { type: "updateSettings", patch: { purchaseApproval: { enabled: true, deputy: null } } })).statusCode).toBe(200);
    const v = await view(c.id, anna);
    const site = v.me.recruitSites[0];
    await command(c.id, anna, 1, { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: { kind: "unit", name: "Pikes", typeId: "infantry", models: 10, points: 1, equipment: [], skills: [] } });
    const ready = await command(c.id, anna, 1, { type: "setReady", ready: true });
    expect(ready.json().error.code).toBe("APPROVAL_PENDING");
    const req = (await view(c.id, host)).approvals[0];
    const decided = await hostCommand(c.id, host, 1, { type: "decideApproval", requestId: req.id, decision: "correct", price: 90 });
    expect(decided.statusCode).toBe(200);
    expect((await command(c.id, anna, 1, { type: "setReady", ready: true })).statusCode).toBe(200);
    const force = (await view(c.id, anna)).forces.find((f: { ownerId: string; soldiers?: { id: string }[] }) => f.ownerId === v.me.id && (f.soldiers?.length ?? 0) > 0);
    if (force) {
      const up = await command(c.id, anna, 1, { type: "upgradeSoldier", forceId: force.id, soldierId: force.soldiers[0].id, points: 5, equipment: [{ name: "Banner", description: "" }] });
      expect(up.statusCode).toBe(200);
    }
  });

  it("pauses for a battle, takes reports and rolls, then finishes the round", async () => {
    const c = await started();
    const aId = (await view(c.id, anna)).me.id;
    const bId = (await view(c.id, brand)).me.id;
    const { target, aForce } = faceOff(c.id, aId, bId);
    expect((await command(c.id, anna, 1, { type: "planMove", forceId: aForce, to: target })).statusCode).toBe(200);
    expect((await nextRound(c.id, 1)).statusCode).toBe(200);
    let a = await view(c.id, anna);
    expect(a.round).toBe(1);
    expect(a.phase).toBe("intermission");
    const battle = a.battles[0];
    expect(battle.rosters).not.toBeNull();
    expect((await nextRound(c.id, 1)).json().error.code).toBe("BATTLES_OPEN");
    expect((await command(c.id, anna, 1, { type: "reportBattle", battleId: battle.id, winner: bId, outcomes: {} })).statusCode).toBe(200);
    const bUnit = (await view(c.id, brand)).forces.find((f: { ownerId: string }) => f.ownerId === bId).soldiers.find((s: { kind: string }) => s.kind === "unit");
    expect((await command(c.id, brand, 1, { type: "reportBattle", battleId: battle.id, winner: bId, outcomes: { [bUnit.id]: "destroyed" } })).statusCode).toBe(200);
    const rolled = await command(c.id, brand, 1, { type: "rollFate", battleId: battle.id, soldierId: bUnit.id });
    expect(rolled.statusCode).toBe(200);
    a = await view(c.id, anna);
    expect(a.battles[0].status).toBe("resolved");
    expect((await nextRound(c.id, 1)).statusCode).toBe(200);
    expect((await view(c.id, anna)).round).toBe(2);
  });

  it("lets only the host send host commands", async () => {
    const c = await started();
    const b = await view(c.id, brand);
    const f = b.forces.find((x: { ownerId: string }) => x.ownerId === b.me.id);
    const cmd = { type: "editSoldier", forceId: f.id, soldierId: f.soldiers[0].id, patch: { notes: "Veteran" } };
    expect((await hostCommand(c.id, anna, 1, cmd)).statusCode).toBe(403);
    const ok = await hostCommand(c.id, host, 1, cmd);
    expect(ok.statusCode).toBe(200);
    expect((await view(c.id, brand)).forces.find((x: { id: string }) => x.id === f.id).soldiers[0].notes).toBe("Veteran");
  });

  it("still opens a campaign saved by version 0.2 with counted forces", async () => {
    const c = await started();
    const s = readState(c.id) as unknown as Record<string, unknown> & { forces: Record<string, Record<string, unknown>> };
    s.version = 2;
    for (const k of ["recruitments", "merges", "battles", "merchants", "lastAttacked"]) delete s[k];
    for (const f of Object.values(s.forces)) {
      delete f.soldiers;
      delete f.supply;
      f.characters = 1;
      f.units = 2;
    }
    writeState(c.id, s);
    const v = await view(c.id, anna);
    expect(v.forces.find((f: { ownerId: string }) => f.ownerId === v.me.id).soldiers).toHaveLength(3);
    expect((await nextRound(c.id, 1)).statusCode).toBe(200);
  });
});
