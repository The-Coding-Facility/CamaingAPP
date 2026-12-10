import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

describe("host tools", () => {
  it("sets a realm's gold", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Players");
    const anna = await screen.findByRole("region", { name: "Anna" });
    await act(async () => fireEvent.change(within(anna).getByLabelText("Gold"), { target: { value: "900" } }));
    await click(within(anna).getByRole("button", { name: "Save resources" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "setResources", playerId: "p1", resources: expect.objectContaining({ gold: 900 }) }, 1);
  });

  it("announces a text to everyone", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Players");
    await act(async () => fireEvent.change(await screen.findByLabelText("Announcement"), { target: { value: "The king is dead." } }));
    await click(screen.getByRole("button", { name: "Announce" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "announce", to: "all", text: "The king is dead." }, 1);
  });

  it("triggers a Great plague on a chosen field", async () => {
    const state = realmState();
    const field = Object.values(state.fields).find((f) => f.ownerId === "p2")!;
    const { sendHostCommand } = renderCampaign(state, "host");
    await openCampaignTab("Players");
    await act(async () => fireEvent.change(await screen.findByLabelText("Catastrophe"), { target: { value: "great_plague" } }));
    await act(async () => fireEvent.change(screen.getByLabelText("Fields (q,r; empty = random)"), { target: { value: `${field.q},${field.r}` } }));
    await click(screen.getByRole("button", { name: "Trigger catastrophe" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "triggerCatastrophe", catastropheId: "great_plague", fieldIds: [field.id] }, 1);
  });

  it("removes a player after confirming", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Players");
    await click(within(await screen.findByRole("region", { name: "Brand" })).getByRole("button", { name: "Remove player" }));
    await click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove player" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "removePlayer", playerId: "p2" }, 1);
  });

  it("ends the campaign with a winner", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Players");
    await act(async () => fireEvent.change(await screen.findByLabelText("Winner"), { target: { value: "p2" } }));
    await click(screen.getByRole("button", { name: "End campaign" }));
    await click(within(await screen.findByRole("dialog")).getByRole("button", { name: "End campaign" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "endCampaign", winners: ["p2"] }, 1);
  });
});

describe("campaign settings", () => {
  it("the host switches the inactive host on", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Settings");
    await click(await screen.findByRole("switch", { name: /Inactive host/ }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "updateSettings", patch: { inactiveHost: true } }, 1);
  });

  it("a member switches e-mail notifications on", async () => {
    const setEmailNotifications = vi.fn(async () => undefined as never);
    renderCampaign(realmState(), "p1", { kind: "remote", setEmailNotifications }, { emailNotifications: false });
    await openCampaignTab("Settings");
    await click(await screen.findByRole("switch", { name: /E-mail notifications/ }));
    expect(setEmailNotifications).toHaveBeenCalledWith("c1", true);
  });
});
