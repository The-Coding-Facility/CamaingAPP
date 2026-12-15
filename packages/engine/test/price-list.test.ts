import { parsePriceList, type PriceList } from "@warforge/shared";
import { describe, expect, it } from "vitest";
import { recruitmentSites } from "../src/army-commands.js";
import { applyCommand } from "../src/commands.js";
import { createGame } from "../src/game.js";
import { applyHostCommand } from "../src/host-commands.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns, settings } from "./helpers.js";

const mode = crowns();
const [fA, fB] = Object.keys(mode.factions);
const list = (text: string): PriceList => {
  const r = parsePriceList(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.list;
};
const LIST = list(["Fraction, Name, Costs, Traits/Keywords, Range", "-, Sword, 10, Melee,", `${mode.factions[fB!]!.name.en}, Long rifle, 45, Rapid Fire, 24`, "keywords,", "keywords, Description", "Melee, Close combat only"].join("\n"));
const PLAYERS = [
  { id: "A", name: "Anna", factionId: fA!, color: "#e8545b" },
  { id: "B", name: "Brand", factionId: fB!, color: "#5b8fd1" },
];
const game = (priceList: PriceList | null = LIST) => createGame({ mode, settings: settings({ playerCount: 2, startingGold: 1000, ...(priceList ? { priceList } : {}) }), players: PLAYERS });
const squad = { kind: "unit" as const, name: "Blades", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [] };
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return null;
};
function recruit(s: GameState, pid: string, items: { itemId: string; count: number }[]) {
  const site = recruitmentSites(s, mode, pid)[0]!;
  return applyCommand(s, mode, pid, { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: squad, items }).state;
}
const id = (name: string) => LIST.items.find((i) => i.name === name)!.id;

describe("buying equipment from the price list (0.12.0)", () => {
  it("adds the listed costs to the recruit and its equipment", () => {
    const s = recruit(game(), "A", [{ itemId: id("Sword"), count: 3 }]);
    expect(s.players.A!.resources.gold).toBe(1000 - 100 - 30);
    const soldier = s.recruitments[0]!.soldier;
    expect(soldier.points).toBe(130);
    expect(soldier.equipment).toEqual([{ name: "Sword ×3", description: "Melee" }]);
  });

  it("refuses items of another faction and unknown items", () => {
    expect(code(() => recruit(game(), "A", [{ itemId: id("Long rifle"), count: 1 }]))).toBe("NOT_FOR_FACTION");
    expect(code(() => recruit(game(), "A", [{ itemId: "nope", count: 1 }]))).toBe("UNKNOWN_ITEM");
    expect(code(() => recruit(game(null), "A", [{ itemId: "i1", count: 1 }]))).toBe("NO_PRICE_LIST");
    const s = recruit(game(), "B", [{ itemId: id("Long rifle"), count: 1 }]);
    expect(s.recruitments[0]!.soldier.equipment[0]).toEqual({ name: "Long rifle", description: "Range: 24 · Rapid Fire" });
  });

  it("buys equipment for a soldier in the field", () => {
    let s = game();
    const home = s.fieldOrder.find((f) => s.fields[f]!.ownerId === "A")!;
    s.forces.fx = { id: "fx", ownerId: "A", name: "Guard", fieldId: home, soldiers: [{ id: "sx", kind: "unit", name: "Guards", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} };
    s = applyCommand(s, mode, "A", { type: "upgradeSoldier", forceId: "fx", soldierId: "sx", points: 0, equipment: [], items: [{ itemId: id("Sword"), count: 2 }] }).state;
    expect(s.forces.fx!.soldiers[0]!.points).toBe(120);
    expect(s.players.A!.resources.gold).toBe(980);
  });

  it("changes the list only at the next round change and tells everybody in the chat", () => {
    let s = game();
    const cheaper = list("Name, Costs\nSword, 5");
    s = applyHostCommand(s, mode, { type: "setPriceList", list: cheaper }).state;
    expect(s.priceList!.items[0]!.cost).toBe(10);
    expect(projectFor(s, mode, "A").priceList!.items[0]!.cost).toBe(10);
    expect(projectFor(s, mode, "host").pendingPriceList).toBe(true);
    s = endRound(s, mode).state;
    expect(s.priceList!.items[0]!.cost).toBe(5);
    expect(s.pendingPriceList).toBeUndefined();
    const notices = s.messages.filter((m) => m.notice === "priceListUpdated");
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ channel: "proclamation", to: null });
    s = endRound(s, mode).state;
    expect(s.messages.filter((m) => m.notice === "priceListUpdated")).toHaveLength(1);
  });
});
