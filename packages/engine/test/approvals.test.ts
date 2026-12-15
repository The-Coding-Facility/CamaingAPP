import { describe, expect, it } from "vitest";
import { recruitmentSites } from "../src/army-commands.js";
import { applyCommand } from "../src/commands.js";
import { createGame } from "../src/game.js";
import { applyHostCommand } from "../src/host-commands.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, settings } from "./helpers.js";

const mode = crowns();
const PLAYERS = [
  { id: "A", name: "Anna", factionId: Object.keys(mode.factions)[0]!, color: "#e8545b" },
  { id: "B", name: "Brand", factionId: Object.keys(mode.factions)[1]!, color: "#5b8fd1" },
  { id: "C", name: "Cleo", factionId: Object.keys(mode.factions)[2]!, color: "#4fbf6a" },
];
const game = (over: { deputy?: string | null; inactiveHost?: boolean; enabled?: boolean } = {}) =>
  createGame({
    mode,
    settings: settings({ playerCount: 3, startingGold: 2000, inactiveHost: over.inactiveHost ?? false, purchaseApproval: { enabled: over.enabled ?? true, deputy: over.deputy ?? null } }),
    players: PLAYERS,
  });
const squad = (points: number) => ({ kind: "unit" as const, name: `Squad ${points}`, typeId: "infantry", models: 10, points, equipment: [], skills: [] });
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return null;
};
function recruit(s: GameState, pid: string, points: number) {
  const site = recruitmentSites(s, mode, pid)[0]!;
  return applyCommand(s, mode, pid, { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: squad(points) }).state;
}
const requests = (s: GameState) => s.approvals ?? [];

describe("purchase approval (0.12.0)", () => {
  it("leaves recruiting as it was when the campaign does not ask for approval", () => {
    const s = recruit(game({ enabled: false }), "A", 300);
    expect(requests(s)).toEqual([]);
    expect(applyCommand(s, mode, "A", { type: "setReady", ready: true }).state.players.A!.ready).toBe(true);
  });

  it("holds a recruit until approved: Credits are taken, Ready is refused, the recruit does not count down", () => {
    let s = recruit(game(), "A", 300);
    expect(s.players.A!.resources.gold).toBe(1700);
    expect(requests(s)).toMatchObject([{ playerId: "A", kind: "recruit", price: 300 }]);
    expect(code(() => applyCommand(s, mode, "A", { type: "setReady", ready: true }))).toBe("APPROVAL_PENDING");
    const left = s.recruitments[0]!.roundsLeft;
    s = endRound(s, mode).state;
    expect(s.recruitments[0]!.roundsLeft).toBe(left);
    s = applyHostCommand(s, mode, { type: "decideApproval", requestId: requests(s)[0]!.id, decision: "approve" }).state;
    expect(requests(s)).toEqual([]);
    expect(applyCommand(s, mode, "A", { type: "setReady", ready: true }).state.players.A!.ready).toBe(true);
  });

  it("gives the Credits back and drops the recruit when rejected", () => {
    let s = recruit(game(), "A", 300);
    s = applyHostCommand(s, mode, { type: "decideApproval", requestId: requests(s)[0]!.id, decision: "reject" }).state;
    expect(s.players.A!.resources.gold).toBe(2000);
    expect(s.recruitments).toEqual([]);
    expect(requests(s)).toEqual([]);
  });

  it("corrects the price: the difference is charged, and refused when it cannot be paid", () => {
    let s = recruit(game(), "A", 1);
    const id = requests(s)[0]!.id;
    expect(code(() => applyHostCommand(s, mode, { type: "decideApproval", requestId: id, decision: "correct", price: 5000 }))).toBe("NOT_ENOUGH_RESOURCES");
    s = applyHostCommand(s, mode, { type: "decideApproval", requestId: id, decision: "correct", price: 450 }).state;
    expect(s.players.A!.resources.gold).toBe(1550);
    expect(s.recruitments[0]!.soldier.points).toBe(450);
    expect(requests(s)).toEqual([]);
  });

  it("holds a soldier's upgrade until approved and applies it then", () => {
    let s = game({ enabled: false });
    s = recruit(s, "A", 200);
    for (let i = 0; i < 4 && s.recruitments.length > 0; i++) s = endRound(s, mode).state;
    const force = Object.values(s.forces).find((f) => f.ownerId === "A" && f.soldiers.some((x) => x.name === "Squad 200"))!;
    const soldier = force.soldiers.find((x) => x.name === "Squad 200")!;
    s.settings.purchaseApproval = { enabled: true, deputy: null };
    const before = s.players.A!.resources.gold!;
    s = applyCommand(s, mode, "A", { type: "upgradeSoldier", forceId: force.id, soldierId: soldier.id, points: 50, equipment: [{ name: "Banner", description: "" }] }).state;
    expect(s.players.A!.resources.gold).toBe(before - 50);
    expect(s.forces[force.id]!.soldiers.find((x) => x.id === soldier.id)!.points).toBe(200);
    s = applyHostCommand(s, mode, { type: "decideApproval", requestId: requests(s)[0]!.id, decision: "approve" }).state;
    const after = s.forces[force.id]!.soldiers.find((x) => x.id === soldier.id)!;
    expect(after.points).toBe(250);
    expect(after.equipment.map((g) => g.name)).toContain("Banner");
  });

  it("lets the deputy decide for others, and other players decide the deputy's own in a campaign without host", () => {
    let s = recruit(recruit(game({ deputy: "B", inactiveHost: true }), "A", 300), "B", 200);
    const forA = requests(s).find((r) => r.playerId === "A")!.id;
    const forB = requests(s).find((r) => r.playerId === "B")!.id;
    expect(code(() => applyCommand(s, mode, "C", { type: "decideApproval", requestId: forA, decision: "approve" }))).toBe("NOT_ALLOWED");
    expect(code(() => applyCommand(s, mode, "B", { type: "decideApproval", requestId: forB, decision: "approve" }))).toBe("NOT_ALLOWED");
    s = applyCommand(s, mode, "B", { type: "decideApproval", requestId: forA, decision: "approve" }).state;
    s = applyCommand(s, mode, "C", { type: "decideApproval", requestId: forB, decision: "approve" }).state;
    expect(requests(s)).toEqual([]);
  });

  it("shows a realm its own requests and the decider every request it may decide", () => {
    const s = recruit(recruit(game({ deputy: "B" }), "A", 300), "C", 100);
    expect(projectFor(s, mode, "A").approvals.map((r) => [r.playerId, r.canDecide])).toEqual([["A", false]]);
    expect(projectFor(s, mode, "B").approvals.map((r) => [r.playerId, r.canDecide])).toEqual([["A", true], ["C", true]]);
    expect(projectFor(s, mode, "host").approvals.every((r) => r.canDecide)).toBe(true);
    expect(projectFor(s, mode, "B").approvals[0]).toMatchObject({ kind: "recruit", price: 300, soldier: { name: "Squad 300", typeId: "infantry", models: 10 } });
  });

  it("lets the host choose the deputy or switch approval off, which lets everything waiting count", () => {
    let s = recruit(game(), "A", 300);
    expect(code(() => applyHostCommand(s, mode, { type: "updateSettings", patch: { purchaseApproval: { enabled: true, deputy: "Z" } } }))).toBe("BAD_SETTINGS");
    s = applyHostCommand(s, mode, { type: "updateSettings", patch: { purchaseApproval: { enabled: true, deputy: "B" } } }).state;
    expect(s.settings.purchaseApproval).toEqual({ enabled: true, deputy: "B" });
    s = applyHostCommand(s, mode, { type: "updateSettings", patch: { purchaseApproval: { enabled: false, deputy: "B" } } }).state;
    expect(requests(s)).toEqual([]);
    expect(s.recruitments[0]!.pending).toBeUndefined();
    s = applyHostCommand(s, mode, { type: "removePlayer", playerId: "B" }).state;
    expect(s.settings.purchaseApproval!.deputy).toBeNull();
  });
});

