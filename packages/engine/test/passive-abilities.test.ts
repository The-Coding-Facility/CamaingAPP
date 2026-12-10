import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { buildRounds } from "../src/economy-commands.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { viewTradeQuote as marketQuote } from "../src/view-rules.js";
import { projectFor } from "../src/project.js";
import { visibleFieldIds } from "../src/vision.js";
import { crowns } from "./helpers.js";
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
const learn = (s: GameState, pid: string, ...nodes: string[]) => s.players[pid]!.research.done.push(...nodes);
const rp = (s: GameState, pid = "A") => s.players[pid]!.resources.research_points ?? 0;
const res = (s: GameState, r: string, pid = "A") => s.players[pid]!.resources[r] ?? 0;
const rich = (s: GameState) => (s.players.A!.resources.research_points = 1000);

describe("buying with research points", () => {
  it("Iron Supply: iron for research points, 1 point per gold of the price", () => {
    const s0 = realmGame((s) => {
      rich(s);
      learn(s, "A", "war_2_c");
    });
    const gold = marketQuote(projectFor(s0, mode, "A"), mode, "iron", 2, "buy")!.total;
    const s = cmd(s0, "A", { type: "trade", resourceId: "iron", amount: 2, side: "buy", pay: "research_points" });
    expect(rp(s)).toBe(1000 - gold);
    expect(res(s, "gold")).toBe(res(s0, "gold"));
    expect(res(s, "iron")).toBe(res(s0, "iron") + 2);
    expect(marketQuote(projectFor(s0, mode, "A"), mode, "iron", 2, "buy", "research_points")!.total).toBe(gold);
  });

  it("refuses research points without the ability, for other goods, and when there are too few", () => {
    const none = realmGame(rich);
    expect(code(() => cmd(none, "A", { type: "trade", resourceId: "iron", amount: 1, side: "buy", pay: "research_points" }))).toBe("ABILITY_LOCKED");
    const s = realmGame((st) => {
      rich(st);
      learn(st, "A", "war_2_c");
    });
    expect(code(() => cmd(s, "A", { type: "trade", resourceId: "wood", amount: 1, side: "buy", pay: "research_points" }))).toBe("ABILITY_LOCKED");
    s.players.A!.resources.research_points = 1;
    expect(code(() => cmd(s, "A", { type: "trade", resourceId: "iron", amount: 1, side: "buy", pay: "research_points" }))).toBe("NOT_ENOUGH_RESOURCES");
  });

  it("Heavy Goods: sale goods can be bought, with research points only", () => {
    const s0 = realmGame((s) => {
      rich(s);
      learn(s, "A", "economy_2_c");
    });
    expect(code(() => cmd(s0, "A", { type: "trade", resourceId: "furniture", amount: 1, side: "buy" }))).toBe("SALE_ONLY");
    const s = cmd(s0, "A", { type: "trade", resourceId: "furniture", amount: 1, side: "buy", pay: "research_points" });
    expect(res(s, "furniture")).toBe(res(s0, "furniture") + 1);
    expect(rp(s)).toBeLessThan(1000);
  });

  it("Knowledge is Power: prestige for 10 research points each", () => {
    const s0 = realmGame((s) => {
      rich(s);
      learn(s, "A", "union_2_c");
    });
    const s = cmd(s0, "A", { type: "trade", resourceId: "prestige", amount: 3, side: "buy", pay: "research_points" });
    expect(res(s, "prestige")).toBe(res(s0, "prestige") + 3);
    expect(rp(s)).toBe(970);
    expect(marketQuote(projectFor(s0, mode, "A"), mode, "prestige", 3, "buy", "research_points")!.total).toBe(30);
    expect(code(() => cmd(s0, "A", { type: "trade", resourceId: "prestige", amount: 1, side: "buy" }))).toBe("NOT_TRADABLE");
  });
});

describe("Diversion", () => {
  it("pays 10 % of another realm's gold purchase to the holder", () => {
    const s0 = realmGame((s) => learn(s, "B", "economy_1_a"));
    const before = res(s0, "gold", "B");
    const total = marketQuote(projectFor(s0, mode, "A"), mode, "wood", 10, "buy")!.total;
    const s = cmd(s0, "A", { type: "trade", resourceId: "wood", amount: 10, side: "buy" });
    expect(res(s, "gold", "B")).toBe(before + Math.floor(total * 0.1));
    expect(res(s, "gold", "A")).toBe(res(s0, "gold", "A") - total);
  });

  it("does not pay for the holder's own purchases or for sales", () => {
    const s0 = realmGame((s) => learn(s, "A", "economy_1_a"));
    const s = cmd(cmd(s0, "A", { type: "trade", resourceId: "wood", amount: 5, side: "buy" }), "B", { type: "trade", resourceId: "wood", amount: 5, side: "sell" });
    const spent = res(s0, "gold", "A") - res(cmd(s0, "A", { type: "trade", resourceId: "wood", amount: 5, side: "buy" }), "gold", "A");
    expect(res(s, "gold", "A")).toBe(res(s0, "gold", "A") - spent);
  });
});

describe("Supply Diversion and healing in enemy land", () => {
  const wounded = (s: GameState, fieldId: string) => {
    const f = s.forces.a1!;
    f.fieldId = fieldId;
    f.soldiers[0]!.wounds = [{ text: "2d6:4", roll: 4, roundsLeft: 2 }];
  };
  const left = (s: GameState) => s.forces.a1!.soldiers[0]!.wounds[0]?.roundsLeft ?? 0;

  it("wounds heal at half speed in another realm's land", () => {
    const home = endRound(realmGame((s) => wounded(s, "1,0")), mode).state;
    expect(left(home)).toBe(1);
    const abroad = endRound(realmGame((s) => wounded(s, "3,0")), mode).state;
    expect(abroad.forces.a1!.soldiers[0]!.wounds[0]!.roundsLeft).toBe(2);
    expect(abroad.forces.a1!.soldiers[0]!.wounds[0]!.progress).toBeCloseTo(0.5);
  });

  it("heal as at home with Supply Diversion", () => {
    const s = endRound(
      realmGame((st) => {
        wounded(st, "3,0");
        learn(st, "A", "union_1_a");
      }),
      mode,
    ).state;
    expect(left(s)).toBe(1);
  });
});

describe("Spy Network", () => {
  it("sees other realms' fields up to 2 fields beyond the own land", () => {
    const s = realmGame((st) => {
      st.fields["-3,0"]!.ownerId = "B";
      st.fields["3,-3"]!.ownerId = "B";
      learn(st, "A", "union_1_b");
    });
    // A owns 0,0 and 1,0. 3,0 is 2 from 1,0; -3,0 is 3 from 0,0; 3,-3 is 3 from 1,0.
    const plain = visibleFieldIds(realmGame((st) => (st.fields["-3,0"]!.ownerId = "B")), mode, "A");
    const spy = visibleFieldIds(s, mode, "A");
    expect(spy.has("3,0")).toBe(true);
    expect(spy.has("-3,0")).toBe(plain.has("-3,0"));
    expect(spy.has("3,-3")).toBe(false);
  });
});

describe("Diplomatic Ambition", () => {
  it("builds the embassy one round faster", () => {
    expect(buildRounds(mode, "plains", 1, true)).toBe(0);
    expect(buildRounds(mode, "plains", 3, true)).toBe(2);
    expect(buildRounds(mode, "plains", 3)).toBe(3);
  });
});
