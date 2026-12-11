import { describe, expect, it } from "vitest";
import { abilitiesOf, marketBarred } from "../src/abilities.js";
import { applyCommand } from "../src/commands.js";
import { migrateState } from "../src/migrate.js";
import { moveCost } from "../src/movement.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const cmd = (s: GameState, pid: string, c: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, c).state;
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "no error";
};
const next = (s: GameState) => endRound(s, mode).state;
const learn = (s: GameState, pid: string, ...nodes: string[]) => s.players[pid]!.research.done.push(...nodes);

describe("Forced March", () => {
  const game = () => realmGame((s) => learn(s, "A", "war_2_b"));

  it("gives an army one free move for 15 prestige, once per round", () => {
    const s0 = game();
    const ap0 = s0.players.A!.ap;
    const s = cmd(s0, "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" });
    expect(s.players.A!.resources.prestige).toBe(35);
    expect(moveCost(s, mode, s.forces.a1!, "0,0", "0,1")).toBe(0);
    const moved = cmd(s, "A", { type: "planMove", forceId: "a1", to: "0,1" });
    expect(moved.players.A!.ap).toBe(ap0);
    // The free step does not count: the next move costs what a first move costs.
    expect(moveCost(moved, mode, moved.forces.a1!, "0,1", "0,2")).toBe(moveCost(s0, mode, s0.forces.a1!, "0,0", "0,1"));
    expect(code(() => cmd(s, "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }))).toBe("ABILITY_COOLDOWN");
  });

  it("gives the free move back when the step is cancelled", () => {
    const s = cmd(game(), "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" });
    const moved = cmd(s, "A", { type: "planMove", forceId: "a1", to: "0,1" });
    const back = cmd(moved, "A", { type: "cancelMove", forceId: "a1" });
    expect(back.players.A!.ap).toBe(s.players.A!.ap);
    expect(moveCost(back, mode, back.forces.a1!, "0,0", "0,1")).toBe(0);
  });

  it("ends with the round and can be used again in the next one", () => {
    const s = next(cmd(game(), "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }));
    expect(s.forces.a1!.freeMoves ?? 0).toBe(0);
    expect(abilitiesOf(s, mode, "A").find((a) => a.id === "forced_march")!.readyFromRound).toBeNull();
    expect(code(() => cmd(s, "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }))).toBe("no error");
  });

  it("only works for armies, own forces and with enough prestige", () => {
    const horde = game();
    horde.forces.a1!.soldiers = horde.forces.a1!.soldiers.filter((x) => x.kind === "unit");
    expect(code(() => cmd(horde, "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }))).toBe("NOT_AN_ARMY");
    expect(code(() => cmd(game(), "A", { type: "useAbility", abilityId: "forced_march", forceId: "b1" }))).toBe("NOT_YOUR_FORCE");
    const poor = game();
    poor.players.A!.resources.prestige = 10;
    expect(code(() => cmd(poor, "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }))).toBe("NOT_ENOUGH_RESOURCES");
  });

  it("needs the research", () => {
    expect(code(() => cmd(realmGame(), "A", { type: "useAbility", abilityId: "forced_march", forceId: "a1" }))).toBe("ABILITY_LOCKED");
    expect(code(() => cmd(game(), "A", { type: "useAbility", abilityId: "iron_supply" }))).toBe("ABILITY_LOCKED");
  });
});

describe("Spread Rumors", () => {
  const game = () => realmGame((s) => learn(s, "A", "union_2_b"));

  it("bars a realm from the world market for 2 rounds, then cools down for 4", () => {
    const s = cmd(game(), "A", { type: "useAbility", abilityId: "spread_rumors", targetId: "B" });
    expect(s.players.A!.resources.prestige).toBe(0);
    expect(marketBarred(s, "B")).toBe(true);
    expect(code(() => cmd(s, "B", { type: "trade", resourceId: "wood", amount: 1, side: "sell" }))).toBe("MARKET_BARRED");
    expect(code(() => cmd(s, "A", { type: "trade", resourceId: "wood", amount: 1, side: "sell" }))).toBe("no error");
    const r2 = next(s);
    expect(marketBarred(r2, "B")).toBe(true);
    const r3 = next(r2);
    expect(marketBarred(r3, "B")).toBe(false);
    expect(abilitiesOf(r3, mode, "A").find((a) => a.id === "spread_rumors")!.readyFromRound).toBe(s.round + 4);
  });

  it("needs another realm still in the game as target", () => {
    expect(code(() => cmd(game(), "A", { type: "useAbility", abilityId: "spread_rumors", targetId: "A" }))).toBe("BAD_TARGET");
    expect(code(() => cmd(game(), "A", { type: "useAbility", abilityId: "spread_rumors" }))).toBe("BAD_TARGET");
    const gone = game();
    gone.players.B!.eliminated = true;
    expect(code(() => cmd(gone, "A", { type: "useAbility", abilityId: "spread_rumors", targetId: "B" }))).toBe("BAD_TARGET");
  });
});

describe("Ceasefire", () => {
  const game = () =>
    realmGame((s) => {
      learn(s, "A", "union_2_a");
      s.players.A!.resources.prestige = 100;
      s.forces.b1!.fieldId = "2,0";
    });

  it("keeps a realm's forces out of the caster's fields for 3 rounds", () => {
    const s = cmd(game(), "A", { type: "useAbility", abilityId: "ceasefire", targetId: "B" });
    expect(code(() => cmd(s, "B", { type: "planMove", forceId: "b1", to: "1,0" }))).toBe("CEASEFIRE");
    expect(code(() => cmd(s, "B", { type: "planMove", forceId: "b1", to: "2,1" }))).toBe("no error");
    const r4 = next(next(next(s)));
    expect(code(() => cmd(r4, "B", { type: "planMove", forceId: "b1", to: "1,0" }))).not.toBe("CEASEFIRE");
  });

  it("stops a march planned before the ceasefire, without a battle", () => {
    const planned = cmd(game(), "B", { type: "planMove", forceId: "b1", to: "1,0" });
    const s = cmd(planned, "A", { type: "useAbility", abilityId: "ceasefire", targetId: "B" });
    const after = endRound(s, mode).state;
    expect(after.forces.b1!.fieldId).toBe("2,0");
    expect(after.battles).toHaveLength(0);
  });
});

describe("ability views and old saves", () => {
  it("lists researched abilities with their state; others see no foreign bans", () => {
    const s = cmd(realmGame((st) => learn(st, "A", "union_2_b", "war_2_c")), "A", { type: "useAbility", abilityId: "spread_rumors", targetId: "B" });
    const list = abilitiesOf(s, mode, "A");
    expect(list.map((a) => a.id).sort()).toEqual(["iron_supply", "spread_rumors"]);
    expect(list.find((a) => a.id === "iron_supply")!.active).toBe(false);
    expect(list.find((a) => a.id === "spread_rumors")!.readyFromRound).toBe(s.round + 4);
    const a = projectFor(s, mode, "A");
    expect(a.me!.abilities.map((x) => x.id)).toContain("spread_rumors");
    expect(a.bans).toEqual([{ kind: "rumor", by: "A", target: "B", untilRound: s.round + 1 }]);
    expect(projectFor(s, mode, "B").bans).toHaveLength(1);
    expect(projectFor(s, mode, "host").bans).toHaveLength(1);
  });

  it("gives v4 saves empty ability state", () => {
    const v4 = migrateState(fixtureGame(), mode) as unknown as Record<string, unknown>;
    v4.version = 4;
    delete v4.bans;
    for (const p of Object.values(v4.players as Record<string, Record<string, unknown>>)) delete p.abilityCooldowns;
    const s = migrateState(v4 as unknown as GameState, mode);
    expect(s.version).toBe(6);
    expect(s.bans).toEqual([]);
    expect(s.players.A!.abilityCooldowns).toEqual({});
  });
});
