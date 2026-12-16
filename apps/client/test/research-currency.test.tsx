import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { createGame, encodeMapKey, projectFor, weightKeys } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { myItems } from "../src/campaign/price-list-ui.js";
import { useSettings } from "../src/state/settings.js";
import { harnessSettings, openCampaignTab, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

/** Burning Worlds where the first faction has its own research paid with a special resource, and a tax ability. */
function setup(effects: Record<string, number | boolean> = { creditsPerField: 10 }) {
  const m = structuredClone(loadBundledModes()["burning-worlds@0.1.0"]!) as ModeData;
  const fid = Object.keys(m.factions)[0]!;
  const other = Object.keys(m.factions)[1]!;
  m.factions[fid] = { ...m.factions[fid]!, resource: { en: "Scrap", de: "Schrott" }, traits: [{ id: "t", text: { en: "Levy", de: "Abgabe" }, effects }] };
  m.resources.faction_resource = { name: { en: "Special", de: "Sonder" }, start: 0, max: null, market: null, saleOnly: false };
  const tier = Object.keys(m.research)[0]!;
  m.research[tier]!.groups.own = { name: { en: "Own research", de: "Eigene Forschung" }, exclusive: false, factions: [fid], nodes: { own_1: { name: { en: "Scrap works", de: "Schrottwerk" }, cost: 5, unlocks: [], currency: "faction_resource", effects: { productionPct: 10 } } } };
  const s = createGame({ mode: m, settings: { ...harnessSettings, mapKey: encodeMapKey({ seed: 3, ...m.mapgen.defaults }, weightKeys(m)) }, players: [
    { id: "p1", name: "Anna", factionId: fid, color: "#e8545b" },
    { id: "p2", name: "Brand", factionId: other, color: "#5b8fd1" },
  ] });
  return { m, s, other };
}

describe("research paid with a special resource (0.13.0)", () => {
  it("shows its own price and waits for that resource, not for Credits", async () => {
    const { m, s } = setup();
    s.players.p1!.resources.faction_resource = 2;
    renderCampaign(s, "p1", {}, { modeId: "burning-worlds" }, m);
    await openCampaignTab("Research");
    const card = screen.getByRole("listitem", { name: "Scrap works" });
    expect(within(card).getByText("5 Scrap")).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Research Scrap works" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(card).getByText("2/5")).toBeTruthy();
  });

  it("names taxes among the Credits income", async () => {
    const { m, s } = setup();
    renderCampaign(s, "p1", {}, { modeId: "burning-worlds" }, m);
    await openCampaignTab("Economy");
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: /Credits/ })[0]!));
    expect(screen.getAllByText(/Taxes/).length).toBeGreaterThan(0);
  });

  it("lets a faction with anyFactionItems pick items of every faction", () => {
    const { m, s, other } = setup({ anyFactionItems: true });
    s.priceList = { columns: ["Fraction", "Name", "Costs"], keywords: [], items: [{ id: "i1", faction: m.factions[other]!.name.en, name: "Hook", cost: 15, values: {}, keywords: [] }] };
    expect(myItems(projectFor(s, m, "p1"), m).map((i) => i.name)).toEqual(["Hook"]);
    expect(myItems(projectFor(s, m, "p2"), m).map((i) => i.name)).toEqual(["Hook"]);
    const plain = setup({});
    plain.s.priceList = s.priceList;
    expect(myItems(projectFor(plain.s, plain.m, "p1"), plain.m)).toEqual([]);
  });
});
