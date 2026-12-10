import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { autoResolveBattles, readyToAdvance } from "../src/auto-host.js";
import { applyHostCommand, type HostCommand } from "../src/host-commands.js";
import { openBattles } from "../src/battle.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameEvent, GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const host = (s: GameState, c: HostCommand) => applyHostCommand(s, mode, c).state;

describe("host tools", () => {
  it("sets a realm's resources and tells only that realm", () => {
    const s = host(realmGame(), { type: "setResources", playerId: "A", resources: { gold: 900, wood: 5 } });
    expect(s.players.A!.resources).toMatchObject({ gold: 900, wood: 5 });
    expect(projectFor(s, mode, "A").log.some((e) => e.kind === "hostChangedResources")).toBe(true);
    expect(projectFor(s, mode, "B").log.some((e) => e.kind === "hostChangedResources")).toBe(false);
    expect(() => host(realmGame(), { type: "setResources", playerId: "A", resources: { gold: -1 } })).toThrow(expect.objectContaining({ code: "BAD_AMOUNT" }));
  });

  it("announces a text to one realm or to everyone", () => {
    const one = host(realmGame(), { type: "announce", to: ["A"], text: "A storm gathers in the west." });
    expect(projectFor(one, mode, "A").log.some((e) => e.kind === "hostEvent" && e.data.text === "A storm gathers in the west.")).toBe(true);
    expect(projectFor(one, mode, "B").log.some((e) => e.kind === "hostEvent")).toBe(false);
    const all = host(realmGame(), { type: "announce", to: "all", text: "The king is dead." });
    expect(projectFor(all, mode, "B").log.some((e) => e.kind === "hostEvent")).toBe(true);
  });

  it("removes a player: realm gone, land free", () => {
    const s = host(realmGame(), { type: "removePlayer", playerId: "B" });
    expect(s.players.B!.eliminated).toBe(true);
    expect(Object.values(s.forces).some((f) => f.ownerId === "B")).toBe(false);
    expect(s.fields["3,0"]).toMatchObject({ ownerId: null, buildings: [] });
  });

  it("changes campaign settings", () => {
    const s = host(realmGame(), { type: "updateSettings", patch: { inactiveHost: true, lockManualDice: true } });
    expect(s.settings).toMatchObject({ inactiveHost: true, lockManualDice: true });
  });
});

describe("inactive host", () => {
  it("knows when every remaining realm is ready", () => {
    let s = realmGame((st) => (st.players.B!.eliminated = true));
    expect(readyToAdvance(s)).toBe(false);
    s = applyCommand(s, mode, "A", { type: "setReady", ready: true }).state;
    expect(readyToAdvance(s)).toBe(true);
  });

  it("rolls the open battles", () => {
    let s = realmGame((st) => {
      st.forces.a1!.fieldId = "1,0";
      st.forces.b1!.fieldId = "2,0";
    });
    s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "2,0" }).state;
    s = endRound(s, mode).state;
    expect(s.phase).toBe("intermission");
    const events: GameEvent[] = [];
    autoResolveBattles(s, mode, events);
    expect(openBattles(s)).toEqual([]);
    expect(events.some((e) => e.kind === "battleResolved")).toBe(true);
    expect(endRound(s, mode).state.round).toBe(5);
  });
});

describe("economy log", () => {
  it("keeps each realm's resources per round", () => {
    const s = endRound(endRound(realmGame(), mode).state, mode).state;
    expect(s.players.A!.history.map((h) => h.round)).toEqual([5, 6]);
    expect(s.players.A!.history[0]!.resources.gold).toBeGreaterThan(0);
  });
});

describe("advance without host", () => {
  it("ends a round with a battle in one go", async () => {
    const { advanceWithoutHost } = await import("../src/auto-host.js");
    let s = realmGame((st) => {
      st.forces.a1!.fieldId = "1,0";
      st.forces.b1!.fieldId = "2,0";
    });
    s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "2,0" }).state;
    const res = advanceWithoutHost(s, mode);
    expect(res.state.round).toBe(5);
    expect(res.state.phase).toBe("orders");
    expect(res.state.log.some((e) => e.kind === "battleResolved")).toBe(true);
  });
});
