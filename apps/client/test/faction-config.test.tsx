import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary } from "@warforge/engine";
import { parsePriceList, writeFactionConfigFile, type PriceList } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { JoinScreen } from "../src/screens/JoinScreen.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const click = (el: Element) => act(async () => fireEvent.click(el));
const next = () => click(screen.getByRole("button", { name: "Next" }));
const LIST = (() => {
  const r = parsePriceList("Fraction, Name, Costs, Traits/Keywords\n-, Sword, 10, Melee\nAsh Kings, Chain axe, 25, Melee\nkeywords,\nkeywords, Description\nMelee, Close combat only");
  if (!r.ok) throw new Error("bad list");
  return r.list as PriceList;
})();

async function wizardTo(step: string) {
  const bw = loadBundledModes()["burning-worlds"]!;
  const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
  renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(bw)], createCampaign: create }) });
  await screen.findByText("Burning Worlds");
  fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Dust" } });
  for (let i = 0; i < 10 && !screen.queryByRole("heading", { name: step }); i++) await next();
  return create;
}

describe("faction configuration in the wizard (Burning Worlds, 0.12.0)", () => {
  it("comes right after the map: a new configuration with a created faction, saved with the price list", async () => {
    const create = await wizardTo("Faction configuration");
    expect(screen.getByRole("heading", { name: "Faction configuration" })).toBeTruthy();
    await click(screen.getByRole("radio", { name: "New configuration" }));
    await next();
    expect(screen.getByRole("heading", { name: "Faction creator" })).toBeTruthy();
    expect(screen.getByText(/Without created factions the mode's own factions stay/)).toBeTruthy();
    await click(screen.getByRole("button", { name: "New faction" }));
    fireEvent.change(screen.getByLabelText("Name of faction 1"), { target: { value: "Ash Kings" } });
    const type = screen.getByLabelText("Type of faction 1") as HTMLSelectElement;
    expect([...type.options].map((o) => o.textContent)).toHaveLength(15);
    expect(type.options[0]!.textContent).toBe("Foundry Kin");
    expect(screen.getByText(/Brings: Scrap/)).toBeTruthy();
    await next();
    expect(screen.getByRole("heading", { name: "Price list" })).toBeTruthy();
    const save = screen.getByRole("link", { name: "Save configuration" });
    expect(save.getAttribute("download")).toBe("faction-configuration.json");
    expect(decodeURIComponent(save.getAttribute("href")!)).toContain("Ash Kings");
    await click(screen.getByRole("button", { name: "Create campaign" }));
    expect(create.mock.calls[0]![0].settings.factionConfig).toEqual({ factions: [{ name: "Ash Kings", typeId: "foundry_kin" }] });
  });

  it("needs names that differ before going on", async () => {
    await wizardTo("Faction configuration");
    await next();
    await click(screen.getByRole("button", { name: "New faction" }));
    await click(screen.getByRole("button", { name: "New faction" }));
    fireEvent.change(screen.getByLabelText("Name of faction 1"), { target: { value: "Ash Kings" } });
    fireEvent.change(screen.getByLabelText("Name of faction 2"), { target: { value: "ash kings" } });
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    await click(screen.getByRole("button", { name: "Remove faction 2" }));
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("loads a saved configuration: its factions and its price list", async () => {
    const create = await wizardTo("Faction configuration");
    await click(screen.getByRole("radio", { name: "Load configuration" }));
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    const text = writeFactionConfigFile([{ name: "Ash Kings", typeId: "foundry_kin" }, { name: "Rust Saints", typeId: "foundry_kin" }], LIST);
    await act(async () => fireEvent.change(screen.getByLabelText("Configuration file"), { target: { files: [new File([text], "faction-configuration.json")] } }));
    await waitFor(() => expect(screen.getByText("2 factions · price list with 2 items")).toBeTruthy());
    await next();
    expect((screen.getByLabelText("Name of faction 2") as HTMLInputElement).value).toBe("Rust Saints");
    await next();
    expect(screen.getByText("2 items · 1 keyword")).toBeTruthy();
    await click(screen.getByRole("button", { name: "Create campaign" }));
    const settings = create.mock.calls[0]![0].settings;
    expect(settings.factionConfig!.factions.map((f) => f.name)).toEqual(["Ash Kings", "Rust Saints"]);
    expect(settings.priceList!.items.map((i) => i.name)).toEqual(["Sword", "Chain axe"]);
  });

  it("explains a file that is not a configuration", async () => {
    await wizardTo("Faction configuration");
    await click(screen.getByRole("radio", { name: "Load configuration" }));
    await act(async () => fireEvent.change(screen.getByLabelText("Configuration file"), { target: { files: [new File(["Name, Costs"], "list.txt")] } }));
    await waitFor(() => expect(screen.getByText("This is not a faction configuration file.")).toBeTruthy());
  });
});

describe("joining a campaign with created factions (0.12.0)", () => {
  it("offers the campaign's factions instead of the mode's", async () => {
    const bw = modeSummary(loadBundledModes()["burning-worlds"]!);
    const backend = fakeBackend(user, {
      listModes: async () => [bw],
      previewInvite: async () => ({ id: "c1", name: "Dust", modeId: "burning-worlds", status: "setup", playerCount: 4, joinedCount: 0, allowDuplicateFactions: false, takenFactions: [], takenColors: [],
        factions: [{ id: "faction_1", name: { en: "Ash Kings", de: "Ash Kings" } }, { id: "faction_2", name: { en: "Rust Saints", de: "Rust Saints" } }] }),
    });
    renderApp(<JoinScreen />, { backend });
    fireEvent.change(screen.getByLabelText("Invite code"), { target: { value: "7qk2m9xa" } });
    await click(screen.getByRole("button", { name: "Find campaign" }));
    const factions = await screen.findByRole("radiogroup", { name: "Faction" });
    expect(within(factions).getAllByRole("radio").map((r) => r.closest("label")!.textContent)).toEqual([expect.stringContaining("Ash Kings"), expect.stringContaining("Rust Saints")]);
  });
});

describe("a created faction's own research (0.12.0)", () => {
  it("shows up on its research page only", async () => {
    const { applyFactionConfig, createGame, encodeMapKey, weightKeys } = await import("@warforge/engine");
    const { renderCampaign, openCampaignTab } = await import("./campaign-harness.js");
    const bw = applyFactionConfig(loadBundledModes()["burning-worlds"]!, { factions: [{ name: "Ash Kings", typeId: "foundry_kin" }, { name: "Rust Saints", typeId: "foundry_kin" }] });
    const { harnessSettings } = await import("./campaign-harness.js");
    const s = createGame({ mode: bw, settings: { ...harnessSettings, mapKey: encodeMapKey({ seed: 5, ...bw.mapgen.defaults }, weightKeys(bw)) }, players: [
      { id: "p1", name: "Anna", factionId: "faction_1", color: "#e8545b" },
      { id: "p2", name: "Brand", factionId: "faction_2", color: "#5b8fd1" },
    ] });
    renderCampaign(s, "p1", {}, { modeId: "burning-worlds" }, bw);
    await openCampaignTab("Research");
    expect(screen.getByRole("heading", { name: "Ash Kings" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Rust Saints" })).toBeNull();
    expect(screen.getByRole("listitem", { name: "Machine shop" })).toBeTruthy();
  });
});

describe("created factions in test mode (0.12.0)", () => {
  it("are the factions the players on this device choose from", async () => {
    const bw = loadBundledModes()["burning-worlds"]!;
    const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "active" as const, round: 1, playerCount: 2, joinedCount: 2, isHost: true, createdAt: "" }));
    renderApp(<CreateWizard />, { backend: { ...fakeBackend(user, { listModes: async () => [modeSummary(bw)], createCampaign: create }), kind: "local" } });
    await screen.findByText("Burning Worlds");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Dust" } });
    for (let i = 0; i < 10 && !screen.queryByRole("heading", { name: "Faction creator" }); i++) await next();
    await click(screen.getByRole("button", { name: "New faction" }));
    await click(screen.getByRole("button", { name: "New faction" }));
    fireEvent.change(screen.getByLabelText("Name of faction 1"), { target: { value: "Ash Kings" } });
    fireEvent.change(screen.getByLabelText("Name of faction 2"), { target: { value: "Rust Saints" } });
    for (let i = 0; i < 4 && !screen.queryByLabelText("Name 1"); i++) await next();
    const choice = screen.getAllByLabelText("Faction")[0] as HTMLSelectElement;
    expect([...choice.options].map((o) => o.textContent)).toEqual(["Ash Kings", "Rust Saints"]);
    fireEvent.change(screen.getByLabelText("Name 1"), { target: { value: "Anna" } });
    fireEvent.change(screen.getByLabelText("Name 2"), { target: { value: "Brand" } });
    await click(screen.getByRole("button", { name: "Create campaign" }));
    expect(create.mock.calls[0]![0].localPlayers!.map((p) => p.factionId)).toEqual(["faction_1", "faction_2"]);
  });
});
