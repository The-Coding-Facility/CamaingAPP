import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

describe("diplomacy tab", () => {
  it("proposes a non-aggression pact", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Diplomacy");
    await click(await screen.findByRole("button", { name: "Propose to Brand" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "proposeTreaty", to: "p2", kind: "non_aggression" }, 1, undefined);
  });

  it("explains why a treaty needs research", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Diplomacy");
    const card = await screen.findByRole("article", { name: "Brand" });
    const { fireEvent, act } = await import("@testing-library/react");
    await act(async () => fireEvent.change(within(card).getByRole("combobox", { name: "Treaty for Brand" }), { target: { value: "peace_treaty" } }));
    expect(within(card).getByText("Research needed first.")).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Propose to Brand" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("accepts an offer that has arrived", async () => {
    const { sendCommand } = renderCampaign(realmState((s) => s.diplomacy.offers.push({ id: "o9", from: "p2", to: "p1", kind: "alliance", arrivesRound: 1, byHost: false })));
    await openCampaignTab("Diplomacy");
    const offer = await screen.findByRole("listitem", { name: "Offer from Brand" });
    await click(within(offer).getByRole("button", { name: "Accept" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "answerOffer", offerId: "o9", accept: true }, 1, undefined);
  });

  it("lets the host deliver an offer between two realms", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Diplomacy");
    await click(await screen.findByRole("button", { name: "Deliver offer now" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "createOffer", from: "p1", to: "p2", kind: "non_aggression" }, 1);
  });

  it("lists every embassy for the host (0.10.0)", async () => {
    let where = { q: 0, r: 0 };
    renderCampaign(
      realmState((s) => {
        const field = Object.values(s.fields).find((f) => f.ownerId === "p2")!;
        where = { q: field.q, r: field.r };
        s.diplomacy.embassies.push({ id: "e1", ownerId: "p1", hostId: "p2", fieldId: field.id, readyRound: 1, extensions: ["trade_agreement"] });
        s.diplomacy.embassies.push({ id: "e2", ownerId: "p2", hostId: "p1", fieldId: Object.values(s.fields).find((f) => f.ownerId === "p1")!.id, readyRound: 3, extensions: [] });
      }),
      "host",
    );
    await openCampaignTab("Diplomacy");
    const list = await screen.findByRole("region", { name: "Embassies" });
    expect(within(list).getByText(`Anna in Brand · Field ${where.q},${where.r} · Trade agreement`)).toBeTruthy();
    expect(within(list).getByText(/^Brand in Anna · Field -?\d+,-?\d+ · ready in round 3$/)).toBeTruthy();
  });
});
