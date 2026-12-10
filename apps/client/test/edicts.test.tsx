import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

describe("edicts tab", () => {
  it("issues Propaganda", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Edicts");
    await click(await screen.findByRole("button", { name: "Issue Propaganda" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "issueEdict", edictId: "propaganda" }, 1, undefined);
  });

  it("shows when a used edict is ready again", async () => {
    renderCampaign(realmState((s) => (s.players.p1!.edicts.cooldowns.propaganda = 4)));
    await openCampaignTab("Edicts");
    const card = await screen.findByRole("listitem", { name: "Propaganda" });
    expect(within(card).getByText("Ready again in round 4")).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Issue Propaganda" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks which realm to spy on", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Edicts");
    const issue = await screen.findByRole("button", { name: "Issue Send spies" });
    expect((issue as HTMLButtonElement).disabled).toBe(true);
    await act(async () => fireEvent.change(screen.getByRole("combobox", { name: "Target for Send spies" }), { target: { value: "p2" } }));
    await click(issue);
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "issueEdict", edictId: "send_spies", targetPlayerId: "p2" }, 1, undefined);
  });

  it("proclaims a decree", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Edicts");
    await click(await screen.findByRole("button", { name: "Decrees" }));
    await click(await screen.findByRole("button", { name: "Proclaim Tax reform" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "setDecree", decreeId: "tax_reform", on: true }, 1, undefined);
  });

  it("marks an infected field in the field sheet", async () => {
    const state = realmState();
    const capital = Object.values(state.fields).find((f) => f.ownerId === "p1")!;
    capital.infected = true;
    renderCampaign(state);
    await openCampaignTab("Atlas");
    const hex = await screen.findByRole("button", { name: new RegExp(`^Field ${capital.q},${capital.r} `) });
    await click(hex);
    expect(await screen.findByText("Infected")).toBeTruthy();
  });
});
