import { describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import { economyOf } from "../src/economy.js";
import { rollRandomEvents } from "../src/events.js";
import { applyHostCommand } from "../src/host-commands.js";
import { endRound } from "../src/round.js";
import type { GameEvent, GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const base = crowns();
/** The mode with random events that always happen and only the given events. */
function only(ids: string[]): ModeData {
  const m = structuredClone(base);
  m.events.random.chancePct = 100;
  m.events.random.events = Object.fromEntries(ids.map((id) => [id, base.events.random.events[id]!]));
  return m;
}
const withEvents = (build: (s: GameState) => void = () => undefined) => realmGame((s) => { s.settings.randomEvents = true; build(s); });

describe("random events", () => {
  it("do not happen when the campaign switched them off", () => {
    const s = realmGame();
    rollRandomEvents(s, only(["bandit_raid"]), []);
    expect(s.players.A!.resources.gold).toBe(1000);
  });

  it("Bandit raid steals 100 gold but never more than there is", () => {
    const s = withEvents((st) => (st.players.A!.resources.gold = 50));
    const events: GameEvent[] = [];
    rollRandomEvents(s, only(["bandit_raid"]), events);
    expect(s.players.A!.resources.gold).toBe(0);
    expect(s.players.B!.resources.gold).toBe(900);
    expect(events).toContainEqual(expect.objectContaining({ kind: "randomEvent", visibleTo: ["A"], data: { eventId: "bandit_raid" } }));
  });

  it("Good harvest brings 40 food", () => {
    const s = withEvents();
    const food = s.players.A!.resources.food ?? 0;
    rollRandomEvents(s, only(["good_harvest"]), []);
    expect(s.players.A!.resources.food).toBe(food + 40);
  });

  it("a mine collapse needs a deep shaft", () => {
    const s = withEvents((st) => st.fields["1,0"]!.buildings.push({ id: "m1", typeId: "mine", extensions: ["deep_shaft"] }));
    const events: GameEvent[] = [];
    rollRandomEvents(s, only(["mine_collapse"]), events);
    expect(events.filter((e) => e.kind === "randomEvent").map((e) => e.visibleTo)).toEqual([["A"]]);
    expect(s.fields["1,0"]!.blockedUntil).toBe(s.round + 1);
  });

  it("a traveling merchant makes a type A offer", () => {
    const s = withEvents();
    rollRandomEvents(s, only(["traveling_merchant"]), []);
    expect(s.merchants.filter((o) => o.playerId === "A").map((o) => o.type)).toEqual(["A"]);
  });

  it("are rolled at the end of a round", () => {
    const s = endRound(withEvents(), only(["good_harvest"])).state;
    expect(s.log.filter((e) => e.kind === "randomEvent")).toHaveLength(2);
  });
});

describe("catastrophes", () => {
  it("the host's Great plague infects the fields he names and tells their owners", () => {
    const { state, events } = applyHostCommand(realmGame(), base, { type: "triggerCatastrophe", catastropheId: "great_plague", fieldIds: ["0,0", "1,0", "3,0"] });
    expect(["0,0", "1,0", "3,0"].every((id) => state.fields[id]!.infected)).toBe(true);
    expect(events).toContainEqual(expect.objectContaining({ kind: "catastrophe", visibleTo: "all", data: { catastropheId: "great_plague" } }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "catastropheHit", visibleTo: ["A"], data: { catastropheId: "great_plague", fieldIds: ["0,0", "1,0"] } }));
  });

  it("a Small plague without named fields hits one random claimed field", () => {
    const { state } = applyHostCommand(realmGame(), base, { type: "triggerCatastrophe", catastropheId: "small_plague" });
    const hit = Object.values(state.fields).filter((f) => f.infected);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.ownerId).not.toBeNull();
  });

  it("a Sandstorm stops desert fields for this round", () => {
    const s0 = realmGame((st) => (st.fields["1,0"]!.terrain = "desert"));
    const { state } = applyHostCommand(s0, base, { type: "triggerCatastrophe", catastropheId: "sandstorm" });
    expect(state.fields["1,0"]!.blockedUntil).toBe(state.round);
    expect(economyOf(state, base, "A").parts.find((p) => p.instanceId === "lum1")!.produces.wood ?? 0).toBe(0);
  });

  it("rejects an unknown catastrophe", () => {
    expect(() => applyHostCommand(realmGame(), base, { type: "triggerCatastrophe", catastropheId: "meteor" })).toThrow(expect.objectContaining({ code: "UNKNOWN_CATASTROPHE" }));
  });
});
