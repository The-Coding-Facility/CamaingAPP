import { describe, expect, it } from "vitest";
import { parseFactionConfigFile, parsePriceList, writeFactionConfigFile } from "../src/index.js";

const list = (() => {
  const r = parsePriceList(["Fraction, Name, Costs, Traits/Keywords", "-, Sword, 10, Melee", "Ash Kings, Chain axe, 25, Melee", "keywords,", "keywords, Description", "Melee, Close combat only"].join("\n"));
  if (!r.ok) throw new Error("bad list");
  return r.list;
})();

describe("faction configuration file (0.12.0)", () => {
  it("round-trips the factions and the price list", () => {
    const text = writeFactionConfigFile([{ name: "Ash Kings", typeId: "placeholdertype" }], list);
    const back = parseFactionConfigFile(text);
    expect(back).toEqual({ ok: true, factions: [{ name: "Ash Kings", typeId: "placeholdertype" }], priceList: list });
  });

  it("keeps a configuration without a price list", () => {
    const back = parseFactionConfigFile(writeFactionConfigFile([{ name: "Rust Saints", typeId: "placeholdertype" }], null));
    expect(back).toEqual({ ok: true, factions: [{ name: "Rust Saints", typeId: "placeholdertype" }], priceList: null });
  });

  it("explains files that are not a faction configuration", () => {
    expect(parseFactionConfigFile("Fraction, Name, Costs")).toMatchObject({ ok: false });
    expect(parseFactionConfigFile(JSON.stringify({ kind: "something else" }))).toMatchObject({ ok: false });
    expect(parseFactionConfigFile(JSON.stringify({ kind: "war-forge-factions", version: 1, factions: [{ name: "", typeId: "x" }] }))).toMatchObject({ ok: false });
  });
});
