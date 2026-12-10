import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { RuleError } from "../src/errors.js";
import { offerMerchant } from "../src/merchant.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();
const game = (): GameState => {
  const s = migrateState(fixtureGame({ round: 4 }), mode);
  s.forces = {};
  s.fields["0,0"]!.ownerId = "A"; // both realms stay in the game
  s.fields["3,0"]!.ownerId = "B";
  s.players.A!.resources.gold = 1000;
  return s;
};

describe("merchants", () => {
  it("type A sells up to 4 listed resources at half the market price, at most 10 each", () => {
    const s = game();
    s.market.wood = 12;
    const o = offerMerchant(s, mode, "A", [], "A");
    expect(o.lines.length).toBeGreaterThan(0);
    expect(o.lines.length).toBeLessThanOrEqual(4);
    for (const l of o.lines) {
      expect(mode.merchants.types.A.goods).toContain(l.resourceId);
      expect(l.left).toBe(10);
      expect(l.price).toBe(Math.max(1, Math.round(s.market[l.resourceId!]! * 0.5)));
    }
  });

  it("type C offers prestige and research points at half the base price", () => {
    const s = game();
    const o = offerMerchant(s, mode, "A", [], "C");
    expect(o.lines.map((l) => l.resourceId).sort()).toEqual(["prestige", "research_points"]);
    expect(o.lines.find((l) => l.resourceId === "prestige")!.price).toBe(15);
  });

  it("never sends type B without items", () => {
    const s = game();
    const noItems = { ...mode, merchants: { ...mode.merchants, items: [] } };
    for (let i = 0; i < 30; i++) expect(offerMerchant(s, noItems, "A", []).type).not.toBe("B");
  });

  it("sells resources and items for gold and logs the purchase", () => {
    let s = game();
    const a = offerMerchant(s, mode, "A", [], "A");
    const b = offerMerchant(s, mode, "A", [], "B");
    const line = a.lines[0]!;
    s = applyCommand(s, mode, "A", { type: "merchantBuy", offerId: a.id, lineId: line.id, amount: 3 }).state;
    expect(s.players.A!.resources[line.resourceId!]).toBe((game().players.A!.resources[line.resourceId!] ?? 0) + 3);
    expect(s.players.A!.resources.gold).toBe(1000 - 3 * line.price);
    expect(s.merchants[0]!.lines[0]!.left).toBe(7);
    s = applyCommand(s, mode, "A", { type: "merchantBuy", offerId: b.id, lineId: b.lines[0]!.id, amount: 1 }).state;
    expect(s.players.A!.items.map((i) => i.name)).toEqual([b.lines[0]!.item!.name]);
    expect(s.log.filter((e) => e.kind === "merchantPurchase")).toHaveLength(2);
    try {
      applyCommand(s, mode, "A", { type: "merchantBuy", offerId: a.id, lineId: line.id, amount: 8 });
      throw new Error("no error");
    } catch (e) {
      expect((e as RuleError).code).toBe("BAD_AMOUNT");
    }
  });

  it("disappears when the next round ends", () => {
    let s = game();
    offerMerchant(s, mode, "A", [], "A");
    s = endRound(s, mode).state;
    expect(s.merchants).toHaveLength(1);
    s = endRound(s, mode).state;
    expect(s.merchants).toHaveLength(0);
  });
});
