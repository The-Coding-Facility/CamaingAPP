import { describe, expect, it } from "vitest";
import { applyEconomyCommand, buildBlocker, extendBlocker, researchCost, researchState, tradeQuote } from "../src/economy-commands.js";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import { viewBuildBlocker, viewCapitalUpgradeBlocker, viewExtendBlocker, viewResearchState, viewSlots, viewTradeQuote } from "../src/view-rules.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

function game() {
  const s = migrateState(fixtureGame(), mode);
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "capA", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["1,0"]!.ownerId = "A";
  s.fields["1,0"]!.buildings = [{ id: "setA", typeId: "settlement", extensions: [] }];
  s.players.A!.resources.gold = 5000;
  s.players.A!.resources.wood = 5000;
  s.players.A!.resources.stone = 5000;
  return s;
}

describe("rule checks on a player's own view", () => {
  it("agree with the checks on the full game state", () => {
    const s = game();
    const v = projectFor(s, mode, "A");
    for (const b of Object.keys(mode.buildings)) for (const f of ["0,0", "1,0"]) expect(viewBuildBlocker(v, mode, f, b), `${b} on ${f}`).toBe(buildBlocker(s, mode, "A", f, b));
    s.players.A!.research.done.push("f1_a");
    const v2 = projectFor(s, mode, "A");
    expect(viewBuildBlocker(v2, mode, "1,0", "farm")).toBe(buildBlocker(s, mode, "A", "1,0", "farm"));
    for (const e of Object.keys(mode.buildings.settlement!.extensions)) expect(viewExtendBlocker(v2, mode, "1,0", "setA", e)).toBe(extendBlocker(s, mode, "A", "1,0", "setA", e));
    for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) for (const n of Object.keys(g.nodes)) expect(viewResearchState(v2, mode, n)).toBe(researchState(s, mode, "A", n));
  });

  it("counts free building slots", () => {
    const s = game();
    s.fields["1,0"]!.buildings.push({ id: "farmA", typeId: "farm", extensions: [] });
    const v = projectFor(s, mode, "A");
    expect(viewSlots(v, mode, "1,0").used).toBe(1);
  });

  it("refuses everything for the host view", () => {
    const v = projectFor(game(), mode, "host");
    expect(viewBuildBlocker(v, mode, "1,0", "farm")).toBe("NOT_YOUR_FIELD");
  });

  it("says when the capital can be upgraded", () => {
    const s = game();
    expect(viewCapitalUpgradeBlocker(projectFor(s, mode, "A"), mode, "castle")).toBe("RESEARCH_REQUIRED");
    expect(viewCapitalUpgradeBlocker(projectFor(s, mode, "A"), mode, "great_castle")).toBe("CAPITAL_LEVEL");
    s.players.A!.research.done.push("f1_n");
    expect(viewCapitalUpgradeBlocker(projectFor(s, mode, "A"), mode, "castle")).toBeNull();
    s.players.A!.capitalUpgrade = { level: "castle", roundsLeft: 1 };
    expect(viewCapitalUpgradeBlocker(projectFor(s, mode, "A"), mode, "castle")).toBe("ALREADY_BUILT");
  });

  it("quotes market trades exactly like the engine", () => {
    const s = game();
    s.market.wood = 11.3;
    const v = projectFor(s, mode, "A");
    const quote = viewTradeQuote(v, mode, "wood", 7, "buy")!;
    expect(quote).toEqual(tradeQuote(11.3, mode.resources.wood!.market!, 7, "buy", mode.rules.economy.market.stepPct));
    const gold = s.players.A!.resources.gold!;
    applyEconomyCommand(s, mode, "A", { type: "trade", resourceId: "wood", amount: 7, side: "buy" }, []);
    expect(gold - s.players.A!.resources.gold!).toBe(quote.total);
    expect(viewTradeQuote(v, mode, "population", 1, "buy")).toBeNull();
  });

  it("knows what a research node costs", () => {
    expect(researchCost(mode, "f1_a")).toBe(100);
  });
});

describe("market quote with edicts", () => {
  it("shows the same total the trade charges under Trade promotion", async () => {
    const { realmGame } = await import("./realm-fixture.js");
    const { applyCommand } = await import("../src/commands.js");
    const { projectFor } = await import("../src/project.js");
    const { viewTradeQuote } = await import("../src/view-rules.js");
    const { crowns } = await import("./helpers.js");
    const mode = crowns();
    const s = applyCommand(realmGame(), mode, "A", { type: "setDecree", decreeId: "trade_promotion", on: true }).state;
    const quote = viewTradeQuote(projectFor(s, mode, "A"), mode, "wood", 10, "buy")!;
    const after = applyCommand(s, mode, "A", { type: "trade", resourceId: "wood", amount: 10, side: "buy" }).state;
    expect(s.players.A!.resources.gold! - after.players.A!.resources.gold!).toBe(quote.total);
  });
});
