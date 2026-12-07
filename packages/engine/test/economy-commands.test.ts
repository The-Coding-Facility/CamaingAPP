import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { tradeQuote } from "../src/economy-commands.js";
import { migrateState } from "../src/migrate.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

/** A owns 0,0 (capital, plains) and 1,0 (settlement, plains) and 0,1 (forest settlement), rich enough to build. */
function rich(over: (s: GameState) => void = () => undefined): GameState {
  const s = migrateState(fixtureGame({ terrain: { "0,1": "forest", "-1,0": "mountains" } }), mode);
  for (const [id, b] of [["0,0", { id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }], ["1,0", { id: "set1", typeId: "settlement", extensions: [] }], ["0,1", { id: "set2", typeId: "settlement", extensions: [] }], ["-1,0", { id: "set3", typeId: "settlement", extensions: [] }]] as const) {
    s.fields[id]!.ownerId = "A";
    s.fields[id]!.buildings = [{ ...b, extensions: [] }];
  }
  Object.assign(s.players.A!.resources, { gold: 5000, wood: 1000, stone: 1000, research_points: 500, prestige: 100, iron: 100 });
  over(s);
  return s;
}
const run = (s: GameState, cmd: Parameters<typeof applyCommand>[3], actor = "A") => applyCommand(s, mode, actor, cmd).state;
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "OK";
};

describe("build", () => {
  it("needs the research", () => {
    expect(code(() => run(rich(), { type: "build", fieldId: "1,0", buildingId: "farm" }))).toBe("RESEARCH_REQUIRED");
  });

  it("pays the cost and starts construction with the terrain's build time", () => {
    const s0 = rich((s) => (s.players.A!.research.done = ["f1_a"]));
    const s = run(s0, { type: "build", fieldId: "0,1", buildingId: "farm" });
    expect(s.players.A!.resources).toMatchObject({ gold: 4500, wood: 800 });
    const farm = s.fields["0,1"]!.buildings.find((b) => b.typeId === "farm")!;
    expect(farm.roundsLeft).toBe(1 + 1); // farm 1 + forest delta 1
    const m = run(s0, { type: "build", fieldId: "-1,0", buildingId: "farm" });
    expect(m.fields["-1,0"]!.buildings.find((b) => b.typeId === "farm")!.roundsLeft).toBe(2); // mountains ×2
  });

  it("refuses foreign fields, missing slots and missing resources", () => {
    const s0 = rich((s) => (s.players.A!.research.done = ["f1_a", "f1_i"]));
    expect(code(() => run(s0, { type: "build", fieldId: "2,0", buildingId: "farm" }))).toBe("NOT_YOUR_FIELD");
    let s = run(s0, { type: "build", fieldId: "-1,0", buildingId: "farm" });
    expect(code(() => run(s, { type: "build", fieldId: "-1,0", buildingId: "mine" }))).toBe("NO_SLOT"); // mountains: 1 slot
    s = run(s0, { type: "build", fieldId: "1,0", buildingId: "farm" });
    s = run(s, { type: "build", fieldId: "1,0", buildingId: "farm" });
    s = run(s, { type: "build", fieldId: "1,0", buildingId: "farm" }); // plains: 2 + 1 bonus
    expect(code(() => run(s, { type: "build", fieldId: "1,0", buildingId: "farm" }))).toBe("NO_SLOT");
    const poor = rich((st) => {
      st.players.A!.research.done = ["f1_a"];
      st.players.A!.resources.wood = 10;
    });
    expect(code(() => run(poor, { type: "build", fieldId: "1,0", buildingId: "farm" }))).toBe("NOT_ENOUGH_RESOURCES");
    expect(code(() => run(s0, { type: "build", fieldId: "1,0", buildingId: "embassy" }))).toBe("STAGE_LOCKED");
    expect(code(() => run(s0, { type: "build", fieldId: "1,0", buildingId: "dragon_lair" }))).toBe("UNKNOWN_BUILDING");
  });
});

describe("extensions, staffing, demolish", () => {
  const withFarm = () => rich((s) => {
    s.players.A!.research.done = ["f1_a", "f1_b", "f1_c", "f1_d"];
    s.fields["1,0"]!.buildings.push({ id: "farm1", typeId: "farm", extensions: [] });
  });

  it("adds at most two extensions and waits for the build time", () => {
    let s = run(withFarm(), { type: "extend", fieldId: "1,0", instanceId: "farm1", extensionId: "windmill" });
    expect(s.fields["1,0"]!.buildings[1]!.pendingExtensions).toEqual([{ id: "windmill", roundsLeft: 1 }]);
    expect(code(() => run(s, { type: "extend", fieldId: "1,0", instanceId: "farm1", extensionId: "windmill" }))).toBe("ALREADY_BUILT");
    s = run(s, { type: "extend", fieldId: "1,0", instanceId: "farm1", extensionId: "orchard" });
    expect(code(() => run(s, { type: "extend", fieldId: "1,0", instanceId: "farm1", extensionId: "large_field" }))).toBe("MAX_EXTENSIONS");
    expect(code(() => run(withFarm(), { type: "extend", fieldId: "1,0", instanceId: "farm1", extensionId: "livestock" }))).toBe("RESEARCH_REQUIRED");
  });

  it("switches parts off and on and demolishes", () => {
    let s = run(withFarm(), { type: "setStaffed", fieldId: "1,0", instanceId: "farm1", key: "self", on: false });
    expect(s.fields["1,0"]!.buildings[1]!.off).toEqual(["self"]);
    s = run(s, { type: "setStaffed", fieldId: "1,0", instanceId: "farm1", key: "self", on: true });
    expect(s.fields["1,0"]!.buildings[1]!.off).toEqual([]);
    s = run(s, { type: "demolish", fieldId: "1,0", instanceId: "farm1" });
    expect(s.fields["1,0"]!.buildings.map((b) => b.typeId)).toEqual(["settlement"]);
    expect(code(() => run(s, { type: "demolish", fieldId: "1,0", instanceId: "set1" }))).toBe("CANNOT_DEMOLISH");
  });
});

describe("research", () => {
  it("pays research points; the node is pending until the next round", () => {
    const s = run(rich(), { type: "research", nodeId: "f1_e" });
    expect(s.players.A!.resources.research_points).toBe(475);
    expect(s.players.A!.research.pending).toEqual(["f1_e"]);
    expect(code(() => run(s, { type: "research", nodeId: "f1_e" }))).toBe("ALREADY_RESEARCHED");
  });

  it("locks tiers above the capital level and enforces exclusive choices", () => {
    expect(code(() => run(rich(), { type: "research", nodeId: "f2_a" }))).toBe("TIER_LOCKED");
    const gc = rich((s) => {
      s.fields["0,0"]!.buildings[0]!.level = "great_castle";
      s.players.A!.resources.research_points = 5000;
    });
    const s = run(gc, { type: "research", nodeId: "f3_w" });
    expect(code(() => run(s, { type: "research", nodeId: "f3_x" }))).toBe("EXCLUSIVE_CHOSEN");
    expect(code(() => run(rich((st) => (st.players.A!.resources.research_points = 10)), { type: "research", nodeId: "f1_a" }))).toBe("NOT_ENOUGH_RESOURCES");
  });
});

describe("capital upgrade and roads", () => {
  it("upgrades to the castle after the research, paying gold, stone and prestige", () => {
    expect(code(() => run(rich(), { type: "upgradeCapital", level: "castle" }))).toBe("RESEARCH_REQUIRED");
    const s = run(rich((st) => (st.players.A!.research.done = ["f1_n"])), { type: "upgradeCapital", level: "castle" });
    expect(s.players.A!.capitalUpgrade).toEqual({ level: "castle", roundsLeft: 1 });
    expect(s.players.A!.resources).toMatchObject({ gold: 3500, stone: 700, prestige: 80 });
    expect(code(() => run(rich((st) => (st.players.A!.research.done = ["f1_n"])), { type: "upgradeCapital", level: "great_castle" }))).toBe("CAPITAL_LEVEL");
  });

  it("builds and removes roads on own fields", () => {
    expect(code(() => run(rich(), { type: "road", fieldId: "1,0", build: true }))).toBe("RESEARCH_REQUIRED");
    let s = run(rich((st) => (st.players.A!.research.done = ["f2_h"])), { type: "road", fieldId: "1,0", build: true });
    expect(s.fields["1,0"]!.road).toBe(true);
    expect(s.players.A!.resources).toMatchObject({ stone: 980, wood: 990 });
    s = run(s, { type: "road", fieldId: "1,0", build: false });
    expect(s.fields["1,0"]!.road).toBe(false);
  });
});

describe("market", () => {
  it("steps the price per unit and clamps it", () => {
    const q = tradeQuote(10, { start: 10, min: 5, max: 30 }, 3, "buy", 2);
    expect(q.unitPrices).toEqual([10, 10, 10]);
    expect(q.total).toBe(30);
    expect(q.endPrice).toBeCloseTo(10 * 1.02 ** 3, 6);
    const big = tradeQuote(29, { start: 10, min: 5, max: 30 }, 5, "buy", 2);
    expect(big.unitPrices).toEqual([29, 30, 30, 30, 30]);
    const sell = tradeQuote(5.2, { start: 10, min: 5, max: 30 }, 3, "sell", 2);
    expect(sell.unitPrices).toEqual([5, 5, 5]);
    expect(sell.endPrice).toBe(5);
  });

  it("gives the same total whether bought at once or in parts", () => {
    const once = run(rich(), { type: "trade", resourceId: "wood", amount: 40, side: "buy" });
    let parts = run(rich(), { type: "trade", resourceId: "wood", amount: 15, side: "buy" });
    parts = run(parts, { type: "trade", resourceId: "wood", amount: 25, side: "buy" });
    expect(parts.players.A!.resources.gold).toBe(once.players.A!.resources.gold);
    expect(parts.market.wood).toBeCloseTo(once.market.wood!, 9);
    expect(once.players.A!.resources.wood).toBe(1040);
  });

  it("refuses sale-only buys, untradable goods and debts", () => {
    expect(code(() => run(rich(), { type: "trade", resourceId: "furniture", amount: 1, side: "buy" }))).toBe("SALE_ONLY");
    expect(code(() => run(rich(), { type: "trade", resourceId: "population", amount: 1, side: "sell" }))).toBe("NOT_TRADABLE");
    expect(code(() => run(rich((s) => (s.players.A!.resources.gold = 5)), { type: "trade", resourceId: "wood", amount: 1, side: "buy" }))).toBe("NOT_ENOUGH_GOLD");
    expect(code(() => run(rich(), { type: "trade", resourceId: "wood", amount: 5000, side: "sell" }))).toBe("NOT_ENOUGH_RESOURCES");
  });

  it("pays sellers with Market Influence 4 gold more per unit", () => {
    const base = run(rich(), { type: "trade", resourceId: "wood", amount: 10, side: "sell" });
    const inf = run(rich((s) => (s.players.A!.research.done = ["economy_2_a"])), { type: "trade", resourceId: "wood", amount: 10, side: "sell" });
    expect(inf.players.A!.resources.gold - base.players.A!.resources.gold).toBe(40);
  });
});
