import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { economyOf } from "../src/economy.js";
import { fieldOutputPct, spreadDisease } from "../src/realm.js";
import { endRound } from "../src/round.js";
import type { GameEvent, GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const wood = (st: GameState) => economyOf(st, mode, "A").parts.find((p) => p.instanceId === "lum1")?.produces.wood ?? 0;
const quarantine = (s: GameState) => applyCommand(s, mode, "A", { type: "issueEdict", edictId: "quarantine" }).state;

describe("disease", () => {
  it("halves the output of an infected field", () => {
    const s = realmGame((st) => (st.fields["1,0"]!.infected = true));
    expect(fieldOutputPct(s, mode, s.fields["1,0"]!)).toBe(50);
    expect(wood(s)).toBe(10);
  });

  it("under quarantine an infected field produces nothing, does not spread and its armies cannot move", () => {
    const s = quarantine(realmGame((st) => {
      st.fields["1,0"]!.infected = true;
      st.forces.a1!.fieldId = "1,0";
      st.forces.a1!.infected = true;
    }));
    expect(fieldOutputPct(s, mode, s.fields["1,0"]!)).toBe(0);
    expect(wood(s)).toBe(0);
    expect(() => applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "2,0" })).toThrow(expect.objectContaining({ code: "QUARANTINE" }));
    const st = structuredClone(s);
    for (let i = 0; i < 20; i++) spreadDisease(st, mode, []);
    expect(Object.values(st.fields).filter((f) => f.infected).map((f) => f.id)).toEqual(["1,0"]);
  });

  it("spreads to neighbouring fields over time and infects armies standing there", () => {
    let s = realmGame((st) => {
      st.fields["1,0"]!.infected = true;
      st.forces.a1!.fieldId = "1,0";
    });
    const events: GameEvent[] = [];
    for (let i = 0; i < 12; i++) spreadDisease(s, mode, events);
    expect(Object.values(s.fields).filter((f) => f.infected).length).toBeGreaterThan(1);
    expect(s.forces.a1!.infected).toBe(true);
    s = endRound(s, mode).state;
    expect(s.fields["1,0"]!.infected).toBe(true);
  });

  it("does not infect the armies of a plague-immune faction", () => {
    const s = realmGame((st) => {
      st.players.A!.factionId = "chaos_3";
      st.fields["1,0"]!.infected = true;
      st.forces.a1!.fieldId = "1,0";
    });
    spreadDisease(s, mode, []);
    expect(s.forces.a1!.infected).toBeFalsy();
  });

  it("an infected army infects the field it stands on", () => {
    const s = realmGame((st) => {
      st.forces.a1!.fieldId = "1,0";
      st.forces.a1!.infected = true;
    });
    for (let i = 0; i < 20 && !s.fields["1,0"]!.infected; i++) spreadDisease(s, mode, []);
    expect(s.fields["1,0"]!.infected).toBe(true);
  });
});
