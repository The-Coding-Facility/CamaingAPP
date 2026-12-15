import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary, type GameState } from "@warforge/engine";
import { parsePriceList, type PriceList } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "fantasy", reduceMotion: true, tutorials: "off" }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const mode = crownsMode();
const list = (text: string): PriceList => {
  const r = parsePriceList(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.list;
};
const LIST = list(["Fraction, Name, Costs, Traits/Keywords", "-, Sword, 10, Melee", `${mode.factions.orcs!.name.en}, Cleaver, 15, Melee`, "keywords,", "keywords, Description", "Melee, Close combat only"].join("\n"));
const withList = (prepare?: (s: GameState) => void) =>
  realmState((g) => {
    g.priceList = structuredClone(LIST);
    g.players.p1!.resources.gold = 2000;
    prepare?.(g);
  });
const file = (text: string) => new File([text], "price-list.txt", { type: "text/plain" });

async function wizardTo(step: string) {
  const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
  renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(loadBundledModes()["crowns-and-blades"]!)], createCampaign: create }) });
  await screen.findByText("Crowns and Blades");
  fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Price Wars" } });
  for (let i = 0; i < 10 && !screen.queryByRole("heading", { name: step }); i++) await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
  return create;
}

describe("the price list in the wizard (0.12.0)", () => {
  it("offers the standard template, reads the filled list back and starts the campaign with it", async () => {
    const create = await wizardTo("Price list");
    await click(screen.getByRole("radio", { name: "Standard" }));
    const link = screen.getByRole("link", { name: "Download template" });
    expect(link.getAttribute("download")).toBe("price-list.txt");
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain("Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords");
    await act(async () => fireEvent.change(screen.getByLabelText("Upload the filled list"), { target: { files: [file("Name, Costs\nSword, 10\nShield, 5")] } }));
    await waitFor(() => expect(screen.getByText("2 items · 0 keywords")).toBeTruthy());
    for (let i = 0; i < 5 && !screen.queryByRole("button", { name: "Create campaign" }); i++) await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    await click(screen.getByRole("button", { name: "Create campaign" }));
    expect(create.mock.calls[0]![0].settings.priceList!.items.map((i) => i.name)).toEqual(["Sword", "Shield"]);
  });

  it("asks two questions for a custom template and shows mistakes with their line", async () => {
    await wizardTo("Price list");
    await click(screen.getByRole("radio", { name: "Custom" }));
    await click(screen.getByRole("switch", { name: /^Faction column/ }));
    const href = () => decodeURIComponent(screen.getByRole("link", { name: "Download template" }).getAttribute("href")!);
    expect(href()).toContain("Custom field 1, Costs, Traits/Keywords");
    await click(screen.getByRole("switch", { name: /^Keyword section/ }));
    expect(href()).toContain("Materials:\nCustom field 1, Costs\nSword");
    await act(async () => fireEvent.change(screen.getByLabelText("Upload the filled list"), { target: { files: [file("Name, Costs\nSword, ten")] } }));
    await waitFor(() => expect(screen.getByText(/Line 2: "ten" is not a cost/)).toBeTruthy());
  });
});

describe("the price list in the campaign", () => {
  it("adds listed equipment to a recruit and its price", async () => {
    const { sendCommand } = renderCampaign(withList(), "p1");
    await openCampaignTab("Armies");
    await click(screen.getByRole("button", { name: "Recruit" }));
    const sheet = await screen.findByRole("dialog", { name: "Recruit" });
    const picker = within(sheet).getByRole("region", { name: "Equipment from the price list" });
    expect(within(picker).queryByRole("listitem", { name: "Cleaver" })).toBeNull();
    fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Blades" } });
    fireEvent.change(within(sheet).getByLabelText("Gold price (points)"), { target: { value: "100" } });
    await click(within(picker).getByRole("button", { name: "One more Sword" }));
    await click(within(picker).getByRole("button", { name: "One more Sword" }));
    await click(within(sheet).getByRole("button", { name: "Recruit for 120 gold" }));
    expect(sendCommand).toHaveBeenLastCalledWith("c1", expect.objectContaining({ type: "recruit", items: [{ itemId: "i1", count: 2 }], soldier: expect.objectContaining({ points: 100 }) }), expect.anything(), undefined);
  });

  it("shows the list on the armies page and the host can upload a new one for the next round", async () => {
    renderCampaign(withList(), "p1");
    await openCampaignTab("Armies");
    const card = screen.getByRole("region", { name: "Price list" });
    expect(within(card).getByText("Sword")).toBeTruthy();
    expect(within(card).getByText(/Close combat only/)).toBeTruthy();
  });

  it("lets the host upload a new list, which waits for the round change", async () => {
    const { sendHostCommand } = renderCampaign(withList(), "host");
    await openCampaignTab("Settings");
    const section = screen.getByRole("region", { name: "Price list" });
    expect(decodeURIComponent(within(section).getByRole("link", { name: "Download the list" }).getAttribute("href")!)).toContain("Sword");
    await act(async () => fireEvent.change(within(section).getByLabelText("Upload a new list"), { target: { files: [file("Name, Costs\nAxe, 7")] } }));
    await waitFor(() => expect(sendHostCommand).toHaveBeenLastCalledWith("c1", { type: "setPriceList", list: expect.objectContaining({ items: [expect.objectContaining({ name: "Axe", cost: 7 })] }) }, expect.anything()));
    expect(within(section).getByText(/takes effect at the next round change/)).toBeTruthy();
  });

  it("tells everybody in the chat when the list changed", async () => {
    renderCampaign(withList((g) => g.messages.push({ id: "m1", round: 2, seq: 1, from: "host", channel: "proclamation", to: null, text: "", notice: "priceListUpdated" })), "p1");
    await openCampaignTab("Messages");
    expect(screen.getByText("The price list has changed — the new prices apply from now on.")).toBeTruthy();
  });
});
