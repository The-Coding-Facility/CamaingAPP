import { describe, expect, it } from "vitest";
import { itemsForFaction, parsePriceList, priceListTemplate, PriceListSchema, writePriceList } from "../src/price-list.js";

describe("price list templates (0.12.0)", () => {
  it("writes the standard table with the sample Sword in the first row and a keyword section", () => {
    const lines = priceListTemplate({ kind: "standard" }).split("\n");
    expect(lines[0]).toBe("Materials:");
    expect(lines[1]).toBe("Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords");
    expect(lines[2]!.split(",").map((c) => c.trim()).slice(0, 2)).toEqual(["-", "Sword"]);
    expect(lines).toContain("keywords,");
    expect(lines).toContain("keywords, Description");
  });

  it("writes the custom table with or without faction column and keyword section", () => {
    const both = priceListTemplate({ kind: "custom", factions: true, keywords: true }).split("\n");
    expect(both[1]).toBe("Fraction, Custom field 1, Costs, Traits/Keywords");
    expect(both[2]!.split(",").map((c) => c.trim())[1]).toBe("Sword");
    expect(both).toContain("keywords,");
    const none = priceListTemplate({ kind: "custom", factions: false, keywords: false }).split("\n");
    expect(none[1]).toBe("Custom field 1, Costs");
    expect(none[2]!.split(",").map((c) => c.trim())[0]).toBe("Sword");
    expect(none).not.toContain("keywords,");
  });

  it("reads back every template it writes", () => {
    for (const style of [{ kind: "standard" as const }, { kind: "custom" as const, factions: true, keywords: true }, { kind: "custom" as const, factions: false, keywords: false }]) {
      const res = parsePriceList(priceListTemplate(style));
      expect(res.ok, JSON.stringify(res)).toBe(true);
      if (res.ok) expect(res.list.items[0]!.name).toBe("Sword");
    }
  });
});

describe("reading a filled price list", () => {
  const filled = [
    "Materials:",
    "Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords, Rarity",
    "-, Sword, -, -, S, -, 1, 10, Melee, Common",
    "Gang 2, Long rifle, 8, 24, 4, -1, 1, 45, Rapid Fire; Unwieldy, Rare",
    '-, "Grenade, frag", 3, 6, 3, -, 1, 25, Blast, Common',
    "",
    "keywords,",
    "keywords, Discription",
    "Melee, Can only be used in close combat",
    "Rapid Fire, Shoots twice, if it stands still",
  ].join("\n");

  it("keeps own columns, factions, costs, keywords and quoted commas", () => {
    const res = parsePriceList(filled);
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const { list } = res;
    expect(list.columns).toEqual(["Fraction", "Name", "SR", "LR", "Str", "AP", "L", "Costs", "Traits/Keywords", "Rarity"]);
    expect(list.items.map((i) => [i.name, i.faction, i.cost])).toEqual([
      ["Sword", null, 10],
      ["Long rifle", "Gang 2", 45],
      ["Grenade, frag", null, 25],
    ]);
    expect(list.items[1]!.keywords).toEqual(["Rapid Fire", "Unwieldy"]);
    expect(list.items[1]!.values.Rarity).toBe("Rare");
    expect(list.keywords).toEqual([
      { name: "Melee", description: "Can only be used in close combat" },
      { name: "Rapid Fire", description: "Shoots twice, if it stands still" },
    ]);
    expect(PriceListSchema.safeParse(list).success).toBe(true);
  });

  it("names the line of every mistake", () => {
    const res = parsePriceList(["Materials:", "Name, SR", "Sword, 1", "", "Fraction, Name, Costs"].join("\n"));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors[0]).toMatchObject({ line: 2, message: expect.stringMatching(/Costs/) });
    const bad = parsePriceList(["Materials:", "Name, Costs", "Sword, ten", "Axe, 5"].join("\n"));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors).toEqual([{ line: 3, message: expect.stringMatching(/cost/i) }]);
  });

  it("writes a list back so it reads the same", () => {
    const res = parsePriceList(filled);
    if (!res.ok) throw new Error("parse");
    const again = parsePriceList(writePriceList(res.list));
    expect(again.ok && again.list).toEqual(res.list);
  });

  it("offers a faction the items without faction and its own", () => {
    const res = parsePriceList(filled);
    if (!res.ok) throw new Error("parse");
    expect(itemsForFaction(res.list, { id: "gang_2", names: ["Gang 2", "Bande 2"] }).map((i) => i.name)).toEqual(["Sword", "Long rifle", "Grenade, frag"]);
    expect(itemsForFaction(res.list, { id: "gang_1", names: ["Gang 1", "Bande 1"] }).map((i) => i.name)).toEqual(["Sword", "Grenade, frag"]);
    expect(itemsForFaction(res.list, { id: "gang_2", names: [] }).map((i) => i.name)).toContain("Sword");
  });
});
