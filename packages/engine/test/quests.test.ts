import { describe, expect, it } from "vitest";
import { applyHostCommand, type HostCommand } from "../src/host-commands.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const host = (s: GameState, c: HostCommand) => applyHostCommand(s, mode, c).state;
const quest = { name: "The lost relic", story: "A relic was stolen.", objective: "Hold the ruins for 2 rounds.", reward: { gold: 300 }, penalty: { prestige: 10 }, participants: ["A"], visibleTo: "all" as const, deadlineRound: 5, immediately: true };

describe("quests", () => {
  it("the host creates and edits a quest", () => {
    let s = host(realmGame(), { type: "saveQuest", quest });
    expect(s.quests[0]).toMatchObject({ name: "The lost relic", status: "open", showFromRound: 4, deadlineRound: 5 });
    s = host(s, { type: "saveQuest", quest: { ...quest, id: s.quests[0]!.id, name: "The stolen relic", immediately: false } });
    expect(s.quests).toHaveLength(1);
    expect(s.quests[0]).toMatchObject({ name: "The stolen relic", showFromRound: 5 });
    expect(() => host(realmGame(), { type: "saveQuest", quest: { ...quest, name: " " } })).toThrow(expect.objectContaining({ code: "EMPTY_NAME" }));
    expect(() => host(realmGame(), { type: "saveQuest", quest: { ...quest, participants: ["Z"] } })).toThrow(expect.objectContaining({ code: "UNKNOWN_PLAYER" }));
  });

  it("done pays the reward to every participant", () => {
    let s = host(realmGame(), { type: "saveQuest", quest });
    s = host(s, { type: "resolveQuest", questId: s.quests[0]!.id, status: "done" });
    expect(s.quests[0]!.status).toBe("done");
    expect(s.players.A!.resources.gold).toBe(1300);
    expect(s.players.B!.resources.gold).toBe(1000);
    expect(() => host(s, { type: "resolveQuest", questId: s.quests[0]!.id, status: "failed" })).toThrow(expect.objectContaining({ code: "QUEST_CLOSED" }));
  });

  it("fails by itself when its last round ends and takes the penalty", () => {
    let s = host(realmGame(), { type: "saveQuest", quest });
    s = endRound(s, mode).state;
    expect(s.quests[0]!.status).toBe("open");
    s = endRound(s, mode).state;
    expect(s.quests[0]!.status).toBe("failed");
    expect(s.players.A!.resources.prestige).toBeLessThan(50);
    expect(s.log.some((e) => e.kind === "questResolved" && e.visibleTo === "all")).toBe(true);
  });
});
