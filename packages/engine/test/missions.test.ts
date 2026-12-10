import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { createGame } from "../src/game.js";
import { resolveQuest } from "../src/quests.js";
import { projectFor } from "../src/project.js";
import type { GameState } from "../src/types.js";
import { crowns, PLAYERS, settings } from "./helpers.js";

const mode = crowns();
const game = (startMissions?: { enabled: boolean; offered: string[]; choices: number }, seed = 777) =>
  createGame({ mode, settings: settings({ ...(startMissions ? { startMissions } : {}) }, { seed }), players: PLAYERS });
const choose = (s: GameState, pid: string, missionId: string) => applyCommand(s, mode, pid, { type: "chooseMission", missionId }).state;
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "no error";
};

describe("start missions", () => {
  it("are off unless the host switches them on", () => {
    const s = game();
    expect(s.missions).toEqual({ offers: {}, chosen: {} });
    expect(projectFor(s, mode, "A").me!.missionOffers).toBeNull();
  });

  it("offer every player the chosen number of different missions, the same for the same seed", () => {
    const s = game({ enabled: true, offered: [], choices: 3 });
    for (const p of PLAYERS) {
      const offers = s.missions.offers[p.id]!;
      expect(offers).toHaveLength(3);
      expect(new Set(offers).size).toBe(3);
      for (const id of offers) expect(mode.missions[id]).toBeTruthy();
    }
    // Ten missions, four players with three each: nobody shares a mission until the pool runs out.
    const all = PLAYERS.flatMap((p) => s.missions.offers[p.id]!);
    expect(new Set(all.slice(0, 9)).size).toBe(9);
    expect(game({ enabled: true, offered: [], choices: 3 }).missions.offers).toEqual(s.missions.offers);
  });

  it("only offer the missions the host ticked", () => {
    const s = game({ enabled: true, offered: ["land_hunger", "first_blood"], choices: 3 });
    for (const p of PLAYERS) expect([...s.missions.offers[p.id]!].sort()).toEqual(["first_blood", "land_hunger"]);
  });

  it("become a secret quest of the player who picks one", () => {
    const s0 = game({ enabled: true, offered: [], choices: 3 });
    const pick = s0.missions.offers.A![0]!;
    const s = choose(s0, "A", pick);
    expect(s.missions.chosen.A).toBe(pick);
    const q = s.quests.find((x) => x.missionId === pick)!;
    expect(q.participants).toEqual(["A"]);
    expect(q.visibleTo).toEqual(["A"]);
    expect(q.reward).toEqual(mode.missions[pick]!.reward);
    const n = mode.missions[pick]!.deadlineRounds;
    expect(q.deadlineRound).toBe(n === null ? null : s.round + n - 1);
    const a = projectFor(s, mode, "A");
    expect(a.me!.missionOffers).toBeNull();
    expect(a.quests.map((x) => x.missionId)).toEqual([pick]);
    const b = projectFor(s, mode, "B");
    expect(b.quests).toHaveLength(0);
    expect(b.me!.missionOffers).toEqual(s.missions.offers.B);
    expect(b.missions).toBeNull();
    expect(projectFor(s, mode, "host").missions!.chosen).toEqual({ A: pick });
  });

  it("can be picked once and only from the offers", () => {
    const s0 = game({ enabled: true, offered: [], choices: 2 });
    const notOffered = Object.keys(mode.missions).find((id) => !s0.missions.offers.A!.includes(id))!;
    expect(code(() => choose(s0, "A", notOffered))).toBe("NOT_OFFERED");
    const s = choose(s0, "A", s0.missions.offers.A![0]!);
    expect(code(() => choose(s, "A", s0.missions.offers.A![1]!))).toBe("ALREADY_CHOSEN");
  });

  it("pay their reward when the host marks them done", () => {
    const s0 = game({ enabled: true, offered: ["land_hunger"], choices: 2 });
    const s = choose(s0, "A", "land_hunger");
    const q = s.quests[0]!;
    const before = s.players.A!.resources.prestige ?? 0;
    resolveQuest(s, q.id, "done", []);
    expect(s.players.A!.resources.prestige).toBe(before + 30);
  });
});
