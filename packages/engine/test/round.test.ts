import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();
const plan = (s: GameState, actor: string, forceId: string, to: string) => applyCommand(s, mode, actor, { type: "planMove", forceId, to }).state;

describe("endRound", () => {
  it("executes a peaceful two-step march and clears the plan", () => {
    let s = fixtureGame({ ap: 6 });
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "A", "a1", "2,-1");
    const next = endRound(s, mode).state;
    expect(next.forces.a1!.fieldId).toBe("2,-1");
    expect(next.forces.a1!.plannedPath).toEqual([]);
    expect(next.forces.a1!.movesThisRound).toBe(0);
  });

  it("turns two players marching into the same empty field into a battle there", () => {
    let s = fixtureGame({ ap: 6 });
    s.forces.b1!.fieldId = "2,0";
    s = plan(s, "A", "a1", "1,0");
    s = plan(s, "B", "b1", "1,0");
    const res = endRound(s, mode);
    expect(res.state.forces.a1!.fieldId).toBe("0,0");
    expect(res.state.forces.b1!.fieldId).toBe("2,0");
    expect(res.state.phase).toBe("intermission");
    expect(res.state.battles.map((b) => b.fieldId)).toEqual(["1,0"]);
  });

  it("stops a march into a field held by another player's force", () => {
    let s = fixtureGame({ ap: 6 });
    s.forces.b1!.fieldId = "2,0";
    s = plan(s, "A", "a1", "1,0");
    s.forces.a1!.plannedPath.push("2,0"); // planned while b1 was hidden
    const next = endRound(s, mode).state;
    expect(next.forces.a1!.fieldId).toBe("1,0");
  });

  it("raises control by 25 % per round up to 100 %", () => {
    let s = fixtureGame();
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      s = endRound(s, mode).state;
      seen.push(s.fields["0,0"]!.controlBy.A!);
    }
    expect(seen).toEqual([25, 50, 75, 100, 100]);
  });

  it("pays 1 prestige per 5 claimed fields", () => {
    const s = fixtureGame();
    s.fieldOrder.slice(0, 10).forEach((id) => (s.fields[id]!.ownerId = "A"));
    expect(endRound(s, mode).state.players.A!.resources.prestige).toBe(22);
  });

  it("refills AP up to the maximum and clears readiness", () => {
    const s = fixtureGame({ ap: 5 });
    s.settings.maxAp = 6;
    s.players.A!.ready = true;
    const next = endRound(s, mode).state;
    expect(next.players.A!.ap).toBe(6);
    expect(next.players.A!.ready).toBe(false);
  });

  it("freezes rivers when winter begins", () => {
    const s = fixtureGame({ round: 9, terrain: { "1,0": "river" } });
    const next = endRound(s, mode).state;
    expect(next.round).toBe(10);
    expect(next.fields["1,0"]!.terrain).toBe("frozen_river");
  });

  it("thaws frozen rivers in spring, destroying what was built and moving forces off", () => {
    const s = fixtureGame({ round: 12, terrain: { "1,0": "frozen_river" } });
    const f = s.fields["1,0"]!;
    f.ownerId = "A";
    f.controlBy = { A: 100 };
    f.buildings = [{ id: "s1", typeId: "settlement", extensions: [] }];
    s.forces.a1!.fieldId = "1,0";
    const res = endRound(s, mode);
    const t = res.state.fields["1,0"]!;
    expect(t.terrain).toBe("river");
    expect(t.buildings).toEqual([]);
    expect(t.ownerId).toBeNull();
    expect(t.controlBy).toEqual({});
    const landed = res.state.fields[res.state.forces.a1!.fieldId]!;
    expect(landed.id).not.toBe("1,0");
    expect(mode.terrain[landed.terrain]!.passable).toBe(true);
    expect(res.events.some((e) => e.kind === "forcePushed")).toBe(true);
  });

  it("makes the announced weather the current weather", () => {
    const s = fixtureGame();
    s.weather = { current: "calm", next: "rain" };
    expect(endRound(s, mode).state.weather.current).toBe("rain");
  });

  it("is deterministic and leaves the input untouched", () => {
    const s = fixtureGame();
    const copy = structuredClone(s);
    expect(endRound(s, mode)).toEqual(endRound(s, mode));
    expect(s).toEqual(copy);
  });
});
