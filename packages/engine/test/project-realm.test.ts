import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const cmd = (s: GameState, pid: string, c: Command) => applyCommand(s, mode, pid, c).state;

describe("realm projection", () => {
  it("shows messages only to sender, recipient and (for prayers) the host", () => {
    let s = cmd(realmGame(), "A", { type: "sendMessage", channel: "direct", to: "B", text: "Secret" });
    s = cmd(s, "B", { type: "sendMessage", channel: "prayer", text: "Help us" });
    s = cmd(s, "B", { type: "sendMessage", channel: "proclamation", text: "Hear ye" });
    expect(projectFor(s, mode, "A").messages.map((m) => m.text)).toEqual(["Secret", "Hear ye"]);
    expect(projectFor(s, mode, "B").messages.map((m) => m.text)).toEqual(["Secret", "Help us", "Hear ye"]);
    expect(projectFor(s, mode, "host").messages.map((m) => m.text)).toEqual(["Help us", "Hear ye"]);
  });

  it("hides quests that are not shown yet or not for this realm", () => {
    const base = { story: "", objective: "", reward: {}, penalty: {}, deadlineRound: null };
    let s = applyHostCommand(realmGame(), mode, { type: "saveQuest", quest: { ...base, name: "Only A", participants: ["A"], visibleTo: ["A"], immediately: true } }).state;
    s = applyHostCommand(s, mode, { type: "saveQuest", quest: { ...base, name: "Later", participants: [], visibleTo: "all", immediately: false } }).state;
    expect(projectFor(s, mode, "A").quests.map((q) => q.name)).toEqual(["Only A"]);
    expect(projectFor(s, mode, "B").quests.map((q) => q.name)).toEqual([]);
    expect(projectFor(s, mode, "host").quests).toHaveLength(2);
    expect(projectFor(endRound(s, mode).state, mode, "B").quests.map((q) => q.name)).toEqual(["Later"]);
  });

  it("shows an offer to the recipient only once it arrived", () => {
    const s = cmd(realmGame(), "A", { type: "proposeTreaty", to: "B", kind: "alliance" });
    expect(projectFor(s, mode, "A").diplomacy.offers).toHaveLength(1);
    expect(projectFor(s, mode, "B").diplomacy.offers).toHaveLength(0);
    expect(projectFor(endRound(s, mode).state, mode, "B").diplomacy.offers).toHaveLength(1);
  });

  it("lists the edicts a realm can issue, marks disease and keeps appointments private", () => {
    let s = realmGame((st) => (st.fields["1,0"]!.infected = true));
    s = cmd(s, "A", { type: "proposeAppointment", title: "Council", at: "2026-12-20T18:00:00.000Z", invitees: ["host"] });
    const a = projectFor(s, mode, "A");
    expect(a.me!.edictOptions.find((o) => o.id === "propaganda")).toMatchObject({ kind: "intervention", blocker: null, cost: { gold: 200, ap: 1 } });
    expect(a.me!.edictOptions.find((o) => o.id === "spread_plague")).toBeUndefined();
    expect(a.fields.find((f) => f.id === "1,0")!.infected).toBe(true);
    expect(a.appointments).toHaveLength(1);
    expect(projectFor(s, mode, "B").appointments).toHaveLength(0);
    expect(projectFor(s, mode, "host").appointments).toHaveLength(1);
  });

  it("shows spectators and everyone at the end the whole map", () => {
    const spectator = projectFor(realmGame((st) => (st.players.B!.eliminated = true)), mode, "B");
    expect(spectator.fields.every((f) => f.visibility === "visible")).toBe(true);
  });
});
