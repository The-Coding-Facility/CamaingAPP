import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { toIso } from "../src/campaign/CalendarTab.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));
const type = async (label: string, value: string) => act(async () => fireEvent.change(screen.getByLabelText(label), { target: { value } }));

describe("messages tab", () => {
  it("sends a direct message to Brand", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Messages");
    await type("Message", "Shall we talk?");
    await click(screen.getByRole("button", { name: "Send" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "sendMessage", channel: "direct", text: "Shall we talk?", to: "p2" }, 1, undefined);
  });

  it("lets the host answer a prayer", async () => {
    const state = realmState((s) => s.messages.push({ id: "m1", round: 1, seq: 1, from: "p1", channel: "prayer", to: "host", text: "Send rain" }));
    const { sendHostCommand } = renderCampaign(state, "host");
    await openCampaignTab("Messages");
    const prayer = await screen.findByRole("article", { name: "From Anna" });
    expect(within(prayer).getByText("Send rain")).toBeTruthy();
    await click(within(prayer).getByRole("button", { name: "Reply to Anna" }));
    await type("Message", "Rain is coming.");
    await click(screen.getByRole("button", { name: "Send" }));
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "sendMessage", channel: "direct", text: "Rain is coming.", to: "p1" }, 1);
  });
});

describe("calendar tab", () => {
  const appt = { id: "a1", title: "Battle night", at: "2026-12-20T18:00:00.000Z", createdBy: "p2", invitees: ["p1", "host"], responses: { p2: "accepted" as const, p1: "pending" as const, host: "declined" as const }, battleId: null, counterOf: null };

  it("marks an appointment someone declined", async () => {
    renderCampaign(realmState((s) => s.appointments.push(appt)));
    await openCampaignTab("Calendar");
    const card = await screen.findByRole("article", { name: "Battle night" });
    expect(within(card).getByText("Host declined")).toBeTruthy();
    expect(card.className).toContain("wf-appt-declined");
  });

  it("sends a counter-proposal with the new time", async () => {
    const { sendCommand } = renderCampaign(realmState((s) => s.appointments.push(appt)));
    await openCampaignTab("Calendar");
    const card = await screen.findByRole("article", { name: "Battle night" });
    await click(within(card).getByRole("button", { name: "Suggest another time" }));
    await act(async () => fireEvent.change(within(card).getByLabelText("New date and time"), { target: { value: "2026-12-21T19:00" } }));
    await click(within(card).getByRole("button", { name: "Send counter-proposal" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "counterAppointment", appointmentId: "a1", at: toIso("2026-12-21T19:00") }, 1, undefined);
  });

  it("proposes a new appointment", async () => {
    const { sendCommand } = renderCampaign(realmState());
    await openCampaignTab("Calendar");
    await type("Title", "Council");
    await type("Date and time", "2026-12-24T17:30");
    await click(screen.getByRole("checkbox", { name: "Brand" }));
    await click(screen.getByRole("button", { name: "Propose" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "proposeAppointment", title: "Council", at: toIso("2026-12-24T17:30"), invitees: ["p2"] }, 1, undefined);
  });
});
