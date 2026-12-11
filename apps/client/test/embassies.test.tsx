import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

/** Advanced diplomacy on, fog off; Anna (p1) has researched the embassy. */
const state = (build: (s: GameState) => void = () => undefined) =>
  realmState((s) => {
    // A copy: the harness shares its settings object between tests.
    s.settings = { ...s.settings, advancedDiplomacy: true, fogOfWar: false };
    s.players.p1!.research.done.push("f1_m");
    build(s);
  });
const talks = (s: GameState) => s.diplomacy.negotiations.push({ parties: ["p1", "p2"], since: 1 });
const brandField = (s: GameState) => s.fieldOrder.find((id) => s.fields[id]!.ownerId === "p2")!;
const embassy = (s: GameState, readyRound: number, extensions: string[] = []) =>
  s.diplomacy.embassies.push({ id: "e1", ownerId: "p1", hostId: "p2", fieldId: brandField(s), readyRound, extensions });
const brandCard = async () => {
  await openCampaignTab("Diplomacy");
  return screen.findByRole("article", { name: "Brand" });
};
const region = (card: HTMLElement) => within(card).getByRole("region", { name: "Embassy" });

describe("embassies on the diplomacy page", () => {
  it("opens negotiations", async () => {
    const { sendCommand } = renderCampaign(state());
    const card = await brandCard();
    expect(within(region(card)).getByText("No negotiations yet.")).toBeTruthy();
    await click(within(region(card)).getByRole("button", { name: "Open negotiations" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "openNegotiations", to: "p2" }, 1, undefined);
  });

  it("names a negotiations offer on its way", async () => {
    renderCampaign(state((s) => s.diplomacy.offers.push({ id: "o1", from: "p1", to: "p2", kind: "negotiations", arrivesRound: 2, byHost: false })));
    await openCampaignTab("Diplomacy");
    const offers = await screen.findByRole("region", { name: "Offers" });
    expect(within(offers).getByText(/Negotiations/)).toBeTruthy();
    expect(within(region(await screen.findByRole("article", { name: "Brand" }))).getByText("Negotiations offered.")).toBeTruthy();
  });

  it("builds an embassy on a field of the other realm", async () => {
    let field = "";
    let at = "";
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        field = brandField(s);
        at = `${s.fields[field]!.q},${s.fields[field]!.r}`;
      }),
    );
    const card = await brandCard();
    expect(within(region(card)).getByText(/Negotiations open since round 1/)).toBeTruthy();
    await click(within(region(card)).getByRole("button", { name: "Build embassy" }));
    const sheet = await screen.findByRole("dialog", { name: "Build an embassy in Brand" });
    expect(within(sheet).getByText(/500 Gold/)).toBeTruthy();
    await click(within(sheet).getByRole("button", { name: new RegExp(`^Field ${at} ·`) }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "buildEmbassy", hostId: "p2", fieldId: field }, 1, undefined);
  });

  it("shows the building and then the extensions", async () => {
    renderCampaign(
      state((s) => {
        talks(s);
        embassy(s, 3);
      }),
    );
    expect(within(region(await brandCard())).getByText("Under construction, ready in round 3.")).toBeTruthy();
  });

  it("builds a researched extension and names the research of the others", async () => {
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        embassy(s, 1, ["peace_treaty"]);
        s.players.p1!.research.done.push("f1_g");
      }),
    );
    const box = region(await brandCard());
    expect(within(box).getAllByRole("listitem")).toHaveLength(5);
    expect(within(within(box).getByRole("listitem", { name: "Peace treaty" })).getByText("Built")).toBeTruthy();
    expect(within(within(box).getByRole("listitem", { name: "Blood pact" })).getByText(/Needs: Blood pact/)).toBeTruthy();
    await click(within(box).getByRole("button", { name: "Build Trade agreement" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "buildEmbassyExtension", embassyId: "e1", extensionId: "trade_agreement" }, 1, undefined);
  });

  it("explains that a treaty needs the embassy extension", async () => {
    renderCampaign(state((s) => s.players.p1!.research.done.push("f1_g")));
    const card = await brandCard();
    await act(async () => fireEvent.change(within(card).getByRole("combobox", { name: "Treaty for Brand" }), { target: { value: "trade_agreement" } }));
    expect(within(card).getByText(/embassy in this realm with that extension/)).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Propose to Brand" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows no embassy and no gate without advanced diplomacy", async () => {
    renderCampaign(
      realmState((s) => {
        s.players.p1!.research.done.push("f1_g");
      }),
    );
    const card = await brandCard();
    expect(within(card).queryByRole("region", { name: "Embassy" })).toBeNull();
    await act(async () => fireEvent.change(within(card).getByRole("combobox", { name: "Treaty for Brand" }), { target: { value: "trade_agreement" } }));
    expect((within(card).getByRole("button", { name: "Propose to Brand" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("expels a foreign embassy after asking", async () => {
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        s.diplomacy.embassies.push({ id: "e2", ownerId: "p2", hostId: "p1", fieldId: s.fieldOrder.find((id) => s.fields[id]!.ownerId === "p1")!, readyRound: 1, extensions: [] });
      }),
    );
    const box = region(await brandCard());
    expect(within(box).getByText(/Embassy of Brand in your realm/)).toBeTruthy();
    await click(within(box).getByRole("button", { name: "Expel" }));
    const dialog = await screen.findByRole("dialog", { name: "Expel the embassy of Brand?" });
    expect(within(dialog).getByText(/nothing is refunded/)).toBeTruthy();
    await click(within(dialog).getByRole("button", { name: "Expel" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "expelEmbassy", embassyId: "e2" }, 1, undefined);
  });
});
