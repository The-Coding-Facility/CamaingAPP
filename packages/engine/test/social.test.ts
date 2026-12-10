import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const cmd = (s: GameState, pid: string, c: Command) => applyCommand(s, mode, pid, c).state;
const host = (s: GameState, c: Parameters<typeof applyHostCommand>[2]) => applyHostCommand(s, mode, c).state;

describe("messages", () => {
  it("stores direct messages, proclamations and prayers in order", () => {
    let s = cmd(realmGame(), "A", { type: "sendMessage", channel: "direct", to: "B", text: " Hail, neighbour! " });
    s = cmd(s, "B", { type: "sendMessage", channel: "proclamation", text: "The north remembers." });
    s = cmd(s, "A", { type: "sendMessage", channel: "prayer", text: "Send rain." });
    s = host(s, { type: "sendMessage", channel: "direct", to: "A", text: "Rain is coming." });
    expect(s.messages.map((m) => [m.from, m.channel, m.to, m.text, m.seq])).toEqual([
      ["A", "direct", "B", "Hail, neighbour!", 1],
      ["B", "proclamation", null, "The north remembers.", 2],
      ["A", "prayer", "host", "Send rain.", 3],
      ["host", "direct", "A", "Rain is coming.", 4],
    ]);
    expect(s.messages[0]!.round).toBe(4);
  });

  it("refuses empty texts, unknown recipients and prayers from the host", () => {
    const s = realmGame();
    expect(() => cmd(s, "A", { type: "sendMessage", channel: "direct", to: "B", text: "   " })).toThrow(expect.objectContaining({ code: "EMPTY_MESSAGE" }));
    expect(() => cmd(s, "A", { type: "sendMessage", channel: "direct", to: "Z", text: "hi" })).toThrow(expect.objectContaining({ code: "UNKNOWN_PLAYER" }));
    expect(() => cmd(s, "A", { type: "sendMessage", channel: "direct", to: "A", text: "hi" })).toThrow(expect.objectContaining({ code: "UNKNOWN_PLAYER" }));
    expect(() => host(s, { type: "sendMessage", channel: "prayer", text: "hi" })).toThrow(expect.objectContaining({ code: "BAD_CHANNEL" }));
  });

  it("works during battles and after the campaign ended", () => {
    const battles = realmGame((st) => (st.phase = "intermission"));
    expect(cmd(battles, "A", { type: "sendMessage", channel: "proclamation", text: "Hold!" }).messages).toHaveLength(1);
    const ended = realmGame((st) => (st.phase = "ended"));
    expect(cmd(ended, "A", { type: "sendMessage", channel: "proclamation", text: "Well played." }).messages).toHaveLength(1);
  });
});

describe("calendar", () => {
  const at = "2026-12-20T18:00:00.000Z";
  const proposed = () => cmd(realmGame(), "A", { type: "proposeAppointment", title: "Battle night", at, invitees: ["B", "host"] });

  it("proposes an appointment the creator has accepted", () => {
    const s = proposed();
    expect(s.appointments[0]).toMatchObject({ title: "Battle night", at, createdBy: "A", invitees: ["B", "host"], responses: { A: "accepted", B: "pending", host: "pending" }, counterOf: null, battleId: null });
    expect(() => cmd(realmGame(), "A", { type: "proposeAppointment", title: "x", at: "someday", invitees: ["B"] })).toThrow(expect.objectContaining({ code: "BAD_DATE" }));
    expect(() => cmd(realmGame(), "A", { type: "proposeAppointment", title: "x", at, invitees: [] })).toThrow(expect.objectContaining({ code: "NO_INVITEES" }));
  });

  it("invitees accept or decline; the creator learns about it", () => {
    let s = proposed();
    const id = s.appointments[0]!.id;
    s = cmd(s, "B", { type: "answerAppointment", appointmentId: id, answer: "declined" });
    s = host(s, { type: "answerAppointment", appointmentId: id, answer: "accepted" });
    expect(s.appointments[0]!.responses).toEqual({ A: "accepted", B: "declined", host: "accepted" });
    expect(s.log.some((e) => e.kind === "appointmentAnswered" && e.visibleTo.includes("A"))).toBe(true);
    expect(() => cmd(s, "A", { type: "answerAppointment", appointmentId: id, answer: "declined" })).toThrow(expect.objectContaining({ code: "NOT_INVITED" }));
  });

  it("a counter-proposal goes to the same people and declines the original", () => {
    let s = proposed();
    const id = s.appointments[0]!.id;
    s = cmd(s, "B", { type: "counterAppointment", appointmentId: id, at: "2026-12-21T18:00:00.000Z" });
    expect(s.appointments[0]!.responses.B).toBe("declined");
    expect(s.appointments[1]).toMatchObject({ createdBy: "B", counterOf: id, invitees: ["host", "A"], responses: { B: "accepted", host: "pending", A: "pending" } });
    expect(s.log.some((e) => e.kind === "appointmentCountered" && e.visibleTo.includes("A"))).toBe(true);
  });

  it("only the creator or the host deletes", () => {
    const s = proposed();
    const id = s.appointments[0]!.id;
    expect(() => cmd(s, "B", { type: "deleteAppointment", appointmentId: id })).toThrow(expect.objectContaining({ code: "NOT_YOURS" }));
    expect(cmd(s, "A", { type: "deleteAppointment", appointmentId: id }).appointments).toEqual([]);
    expect(host(s, { type: "deleteAppointment", appointmentId: id }).appointments).toEqual([]);
  });
});
