import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { projectFor } from "@warforge/engine";
import { ApiError } from "../src/backend/types.js";
import { eventText } from "../src/campaign/event-text.js";
import { errorText } from "../src/state/session.js";
import { i18n } from "../src/i18n/index.js";
import type { Localized } from "../src/state/localized.js";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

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

  it("shows a decree's one-time cost and its delay", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Edicts");
    await click(await screen.findByRole("button", { name: "Decrees" }));
    const card = await screen.findByRole("listitem", { name: "Close Borders" });
    expect(within(card).getByText("One-time cost: 1 AP · 1 Prestige")).toBeTruthy();
    expect(within(card).getByText("Takes effect next round. Lifting it takes a round.")).toBeTruthy();
    expect(within(card).queryByText(/per round/)).toBeNull();
  });

  it("shows a decree that waits for its round and lets you cancel it", async () => {
    const s = realmState((st) => st.players.p1!.edicts.pending.push({ decreeId: "close_borders", on: true, round: st.round + 1 }));
    const { sendCommand } = renderCampaign(s);
    await openCampaignTab("Edicts");
    await click(await screen.findByRole("button", { name: "Decrees" }));
    const card = await screen.findByRole("listitem", { name: "Close Borders" });
    expect(within(card).getByText(`Takes effect in round ${s.round + 1}`)).toBeTruthy();
    await click(within(card).getByRole("button", { name: "Cancel Close Borders" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "setDecree", decreeId: "close_borders", on: false }, 1, undefined);
  });

  it("shows when a decree being lifted ends", async () => {
    const s = realmState((st) => {
      st.players.p1!.edicts.decrees.push("close_borders");
      st.players.p1!.edicts.pending.push({ decreeId: "close_borders", on: false, round: st.round + 1 });
    });
    renderCampaign(s);
    await openCampaignTab("Edicts");
    await click(await screen.findByRole("button", { name: "Decrees" }));
    const card = await screen.findByRole("listitem", { name: "Close Borders" });
    expect(within(card).getByText(`Ends in round ${s.round + 1}`)).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Revoke Close Borders" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("words a waiting decree in the chronicle in English and German", () => {
    const mode = crownsMode();
    const view = projectFor(realmState(), mode, "p1");
    const loc = (x: Localized | undefined | null) => x?.en ?? "";
    const ev = (on: boolean) => ({ round: 1, kind: "decreePending", visibleTo: ["p1"], data: { decreeId: "close_borders", on, round: 2 } });
    expect(eventText(ev(true), view, mode, loc, i18n.getFixedT("en"))).toBe("Close Borders proclaimed — takes effect in round 2.");
    expect(eventText(ev(false), view, mode, loc, i18n.getFixedT("en"))).toBe("Close Borders revoked — ends in round 2.");
    expect(eventText(ev(true), view, mode, loc, i18n.getFixedT("de"))).toMatch(/Runde 2/);
    expect(eventText(ev(false), view, mode, loc, i18n.getFixedT("de"))).toMatch(/endet in Runde 2/);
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

  it("words decree refusals in English and German (0.10.0)", () => {
    for (const [lang, already, notActive] of [
      ["en", "That is already in force or on its way.", "That is not in force."],
      ["de", "Das gilt schon oder ist unterwegs.", "Das gilt gerade nicht."],
    ] as const) {
      const t = i18n.getFixedT(lang);
      expect(errorText(new ApiError(409, "ALREADY", "ALREADY"), t)).toBe(already);
      expect(errorText(new ApiError(409, "NOT_ACTIVE", "NOT_ACTIVE"), t)).toBe(notActive);
    }
  });
});
